/**
 * Gestore offline-first per autenticazione Supabase e sincronizzazione multi-dispositivo.
 */

import {
  SYNC_META_KEY,
  createBrowserStorageAdapter,
  markOnboardingDone,
  sanitizeLoadedData
} from './storage.js';
import { areSyncStatesEqual, mergeHydrationData } from './syncMerge.js';
import {
  SUPABASE_URL,
  getSupabaseClient,
  translateSupabaseError
} from './supabaseClient.js';

const SYNC_DEBOUNCE_MS = 1200;

function getAuthTokenStorageKey() {
  try {
    const host = new URL(SUPABASE_URL).hostname.split('.')[0];
    return `sb-${host}-auth-token`;
  } catch {
    return null;
  }
}

function readSyncMeta(storage) {
  try {
    const raw = storage.getItem(SYNC_META_KEY);
    if (!raw) return { pendingChanges: false, lastSyncedAt: null, userId: null, userEmail: null };
    const parsed = JSON.parse(raw);
    return {
      pendingChanges: Boolean(parsed?.pendingChanges),
      lastSyncedAt: Number.isFinite(Number(parsed?.lastSyncedAt)) ? Number(parsed.lastSyncedAt) : null,
      userId: typeof parsed?.userId === 'string' ? parsed.userId : null,
      userEmail: typeof parsed?.userEmail === 'string' ? parsed.userEmail : null
    };
  } catch {
    return { pendingChanges: false, lastSyncedAt: null, userId: null, userEmail: null };
  }
}

function writeSyncMeta(storage, meta) {
  try {
    storage.setItem(SYNC_META_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota errors
  }
}

export function createCloudSyncManager({
  store,
  storage = createBrowserStorageAdapter(),
  onStatusChange = null,
  onRemoteDataApplied = null,
  onPasswordRecovery = null
}) {
  let meta = readSyncMeta(storage);
  let session = null;
  let status = 'guest'; // 'guest' | 'synced' | 'syncing' | 'pending' | 'offline' | 'error'
  let lastError = null;
  let initialized = false;
  let authListenerBound = false;
  let debounceTimer = null;
  let inFlightSync = null;
  let mutationSeq = 0;

  const isOnline = () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false);

  function hasCachedSessionHint() {
    const key = getAuthTokenStorageKey();
    if (!key) return false;
    return Boolean(storage.getItem(key));
  }

  function emitStatus() {
    onStatusChange?.(getSnapshot());
  }

  function refreshDerivedStatus() {
    if (!session && !hasCachedSessionHint()) {
      status = 'guest';
    } else if (!isOnline()) {
      status = 'offline';
    } else if (meta.pendingChanges) {
      status = 'pending';
    } else if (session) {
      status = 'synced';
    }
  }

  function getSnapshot() {
    return {
      status,
      isOnline: isOnline(),
      isAuthenticated: Boolean(session?.user),
      hasSessionHint: Boolean(session?.user || hasCachedSessionHint()),
      userEmail: session?.user?.email || meta.userEmail || null,
      userId: session?.user?.id || meta.userId || null,
      pendingChanges: Boolean(meta.pendingChanges),
      lastSyncedAt: meta.lastSyncedAt,
      lastError
    };
  }

  function scheduleDebouncedSync() {
    if (debounceTimer) clearTimeout(debounceTimer);
    if (!session?.user || !isOnline()) {
      refreshDerivedStatus();
      emitStatus();
      return;
    }
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      syncNow({ reason: 'debounced_mutation' });
    }, SYNC_DEBOUNCE_MS);
  }

  // Ascolta tutte le mutazioni locali dello store
  store.subscribeMutations(({ reason }) => {
    if (reason === 'cloud_pull') return;
    mutationSeq += 1;
    meta = {
      ...meta,
      pendingChanges: true
    };
    writeSyncMeta(storage, meta);
    if (session?.user) {
      status = isOnline() ? 'pending' : 'offline';
      emitStatus();
      scheduleDebouncedSync();
    }
  });

  async function ensureClientReady() {
    const supabase = await getSupabaseClient();
    if (!authListenerBound) {
      authListenerBound = true;
      supabase.auth.onAuthStateChange((event, nextSession) => {
        session = nextSession || null;
        if (session?.user?.id) {
          meta = {
            ...meta,
            userId: session.user.id,
            userEmail: session.user.email || meta.userEmail || null
          };
          writeSyncMeta(storage, meta);
        }
        if (event === 'PASSWORD_RECOVERY') {
          onPasswordRecovery?.();
        } else if (event === 'SIGNED_OUT') {
          status = 'guest';
          lastError = null;
        } else {
          refreshDerivedStatus();
        }
        emitStatus();
      });
    }
    return supabase;
  }

  async function init() {
    if (initialized && session) return getSnapshot();

    if (typeof window !== 'undefined' && !initialized) {
      window.addEventListener('online', () => {
        lastError = null;
        if (session?.user) {
          syncNow({ reason: 'back_online' });
        } else if (hasCachedSessionHint()) {
          init();
        } else {
          refreshDerivedStatus();
          emitStatus();
        }
      });
      window.addEventListener('offline', () => {
        refreshDerivedStatus();
        emitStatus();
      });
    }
    initialized = true;

    if (!isOnline() && !hasCachedSessionHint()) {
      refreshDerivedStatus();
      emitStatus();
      return getSnapshot();
    }

    try {
      const supabase = await ensureClientReady();
      const { data, error } = await supabase.auth.getSession();
      if (!error && data?.session) {
        session = data.session;
        meta = {
          ...meta,
          userId: session.user.id,
          userEmail: session.user.email || meta.userEmail || null
        };
        writeSyncMeta(storage, meta);
        refreshDerivedStatus();
        emitStatus();
        if (isOnline()) {
          await syncNow({ reason: 'boot' });
        }
      } else {
        session = null;
        refreshDerivedStatus();
        emitStatus();
      }
    } catch {
      // Offline o CDN non raggiungibile: l'app resta 100% utilizzabile in locale
      refreshDerivedStatus();
      emitStatus();
    }

    return getSnapshot();
  }

  async function syncNow({ reason = 'manual', preferRemoteOnEmptyLocal = true } = {}) {
    if (inFlightSync) return inFlightSync;

    const run = async () => {
      if (!isOnline()) {
        status = session || hasCachedSessionHint() ? 'offline' : 'guest';
        emitStatus();
        return { ok: false, reason: 'offline' };
      }

      let supabase;
      try {
        supabase = await ensureClientReady();
        if (!session) {
          const { data } = await supabase.auth.getSession();
          session = data?.session || null;
        }
      } catch (err) {
        status = hasCachedSessionHint() ? 'offline' : 'guest';
        lastError = translateSupabaseError(err);
        emitStatus();
        return { ok: false, reason: 'client_unavailable', error: lastError };
      }

      if (!session?.user) {
        status = 'guest';
        emitStatus();
        return { ok: false, reason: 'guest' };
      }

      status = 'syncing';
      lastError = null;
      emitStatus();

      try {
        const userId = session.user.id;
        const seqBeforeFetch = mutationSeq;
        const { data: remoteRow, error: fetchErr } = await supabase
          .from('user_hydration_data')
          .select('data, updated_at, schema_version')
          .eq('user_id', userId)
          .maybeSingle();

        if (fetchErr) throw fetchErr;

        // Rileggi sempre lo stato locale più recente dopo il fetch per includere eventuali tocchi avvenuti durante l'attesa
        const seqAfterFetch = mutationSeq;
        const localSnapshot = sanitizeLoadedData(store.getState());

        let stateToPush = null;
        let remoteApplied = false;

        if (!remoteRow || !remoteRow.data) {
          stateToPush = localSnapshot;
        } else {
          const sanitizedRemote = sanitizeLoadedData(remoteRow.data);
          const merged = mergeHydrationData(localSnapshot, sanitizedRemote, {
            preferRemoteOnEmptyLocal: preferRemoteOnEmptyLocal && seqBeforeFetch === seqAfterFetch
          });

          if (!areSyncStatesEqual(localSnapshot, merged)) {
            store.replaceState(merged, { fromCloud: true, silent: true });
            remoteApplied = true;
          }

          if (!areSyncStatesEqual(sanitizedRemote, merged) || meta.pendingChanges) {
            stateToPush = merged;
          }
        }

        const seqBeforePush = mutationSeq;
        if (stateToPush) {
          const { error: upsertErr } = await supabase.from('user_hydration_data').upsert(
            {
              user_id: userId,
              data: stateToPush,
              schema_version: 3
            },
            { onConflict: 'user_id' }
          );
          if (upsertErr) throw upsertErr;
        }

        const hasNewLocalEdits = mutationSeq !== seqBeforePush;
        meta = {
          pendingChanges: hasNewLocalEdits,
          lastSyncedAt: Date.now(),
          userId,
          userEmail: session.user.email || meta.userEmail || null
        };
        writeSyncMeta(storage, meta);
        status = hasNewLocalEdits ? (isOnline() ? 'pending' : 'offline') : 'synced';
        lastError = null;
        emitStatus();

        if (remoteApplied) {
          onRemoteDataApplied?.({ reason });
        }

        if (hasNewLocalEdits && isOnline() && !debounceTimer) {
          scheduleDebouncedSync();
        }

        return { ok: true, remoteApplied, pushed: Boolean(stateToPush) };
      } catch (err) {
        lastError = translateSupabaseError(err, 'Errore di sincronizzazione.');
        status = isOnline() ? 'error' : 'offline';
        emitStatus();
        return { ok: false, reason: 'sync_error', error: lastError };
      }
    };

    inFlightSync = run().finally(() => {
      inFlightSync = null;
    });
    return inFlightSync;
  }

  async function signUp({ email, password, name = '', beforeInitialSync = null }) {
    if (!isOnline()) {
      throw new Error('Serve una connessione internet per creare un account.');
    }
    const supabase = await ensureClientReady();
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password
    });
    if (error) {
      throw new Error(translateSupabaseError(error));
    }
    if (!data?.session) {
      throw new Error(
        'Account creato, ma Supabase richiede la conferma email prima di accedere.'
      );
    }

    session = data.session;
    beforeInitialSync?.();
    if (name && name.trim()) {
      store.updateProfile({ name: name.trim() });
    }
    markOnboardingDone(storage);
    meta = {
      pendingChanges: true,
      lastSyncedAt: null,
      userId: session.user.id,
      userEmail: session.user.email || email.trim()
    };
    writeSyncMeta(storage, meta);

    await syncNow({ reason: 'signup', preferRemoteOnEmptyLocal: false });
    return getSnapshot();
  }

  async function signIn({ email, password }) {
    if (!isOnline()) {
      throw new Error('Serve una connessione internet per accedere.');
    }
    const supabase = await ensureClientReady();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password
    });
    if (error) {
      throw new Error(translateSupabaseError(error));
    }
    session = data.session;
    markOnboardingDone(storage);
    meta = {
      ...meta,
      userId: session?.user?.id || null,
      userEmail: session?.user?.email || email.trim()
    };
    writeSyncMeta(storage, meta);

    const syncRes = await syncNow({ reason: 'signin', preferRemoteOnEmptyLocal: true });
    return { snapshot: getSnapshot(), syncRes };
  }

  async function sendPasswordReset(email) {
    if (!isOnline()) {
      throw new Error('Serve una connessione internet per inviare il reset password.');
    }
    const supabase = await ensureClientReady();
    const redirectTo =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}`
        : undefined;
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo
    });
    if (error) {
      throw new Error(translateSupabaseError(error));
    }
  }

  async function updatePassword(newPassword) {
    if (!isOnline()) {
      throw new Error('Serve una connessione internet per aggiornare la password.');
    }
    const supabase = await ensureClientReady();
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      throw new Error(translateSupabaseError(error));
    }
  }

  async function logout() {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    if (session?.user && isOnline() && meta.pendingChanges) {
      await syncNow({ reason: 'pre_logout' }).catch(() => {});
    }

    try {
      const supabase = await ensureClientReady();
      await supabase.auth.signOut({ scope: 'local' });
    } catch {
      // Anche offline possiamo disconnettere la sessione locale
      const key = getAuthTokenStorageKey();
      if (key) storage.removeItem(key);
    }

    session = null;
    meta = { pendingChanges: false, lastSyncedAt: null, userId: null, userEmail: null };
    status = 'guest';
    lastError = null;
    store.wipeForLogout();
    emitStatus();
  }

  async function deleteAccount() {
    if (!isOnline()) {
      throw new Error('Serve una connessione internet per eliminare l’account dal cloud.');
    }
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    const supabase = await ensureClientReady();
    const { error } = await supabase.rpc('delete_own_account');
    if (error) {
      throw new Error(translateSupabaseError(error, 'Impossibile eliminare l’account. Riprova.'));
    }

    await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    const key = getAuthTokenStorageKey();
    if (key) storage.removeItem(key);

    session = null;
    meta = { pendingChanges: false, lastSyncedAt: null, userId: null, userEmail: null };
    status = 'guest';
    lastError = null;
    store.wipeForLogout();
    emitStatus();
  }

  return {
    init,
    getSnapshot,
    syncNow,
    signUp,
    signIn,
    sendPasswordReset,
    updatePassword,
    logout,
    deleteAccount
  };
}
