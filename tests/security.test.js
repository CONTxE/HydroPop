import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ALL_STORAGE_KEYS,
  MAX_BACKUP_BYTES,
  STORAGE_KEY,
  createFixedClock,
  createMemoryStorageAdapter,
  parseBackupJson,
  sanitizeTombstones,
  wipeAllLocalData
} from '../src/storage.js';
import { calculateSmartGoal, createHydrationStore } from '../src/state.js';
import { createCloudSyncManager, getSafeAuthRedirectUrl } from '../src/cloudSync.js';
import { mergeHydrationData } from '../src/syncMerge.js';
import { formatVolume } from '../src/utils/format.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

describe('Security: JSON Backup Import & Prototype Pollution', () => {
  it('rifiuta chiavi pericolose (__proto__, constructor, prototype) a qualsiasi profondità', () => {
    const clock = createFixedClock(new Date(2026, 11, 6, 10, 0, 0));

    const payloads = [
      '{"app":"HydroPop","__proto__":{"polluted":true},"data":{"dailyGoal":2500,"logs":{}}}',
      '{"app":"HydroPop","data":{"dailyGoal":2500,"logs":{},"constructor":{"prototype":{"polluted":true}}}}',
      '{"app":"HydroPop","data":{"dailyGoal":2500,"logs":{},"deletedSipIds":{"__proto__":1795636800000}}}',
      '{"app":"HydroPop","data":{"dailyGoal":2500,"logs":{},"profile":{"prototype":"x"}}}'
    ];

    for (const raw of payloads) {
      assert.throws(() => parseBackupJson(raw, clock));
    }
    assert.equal(({}).polluted, undefined);
  });

  it('rifiuta backup JSON oltre il limite di 5 MB e payload malformati senza crash', () => {
    const clock = createFixedClock(new Date(2026, 11, 6, 10, 0, 0));
    const oversized = `{"app":"HydroPop","data":{"dailyGoal":2500,"logs":{},"pad":"${'a'.repeat(MAX_BACKUP_BYTES + 100)}"}}`;
    assert.throws(() => parseBackupJson(oversized, clock));

    assert.throws(() => parseBackupJson('', clock));
    assert.throws(() => parseBackupJson('not-json', clock));
    assert.throws(() => parseBackupJson('[]', clock));
    assert.throws(() => parseBackupJson('null', clock));
    assert.throws(() => parseBackupJson('{"app":"OtherApp","data":{"dailyGoal":2500,"logs":{}}}', clock));
    assert.throws(() => parseBackupJson('{"app":"HydroPop","data":{"dailyGoal":"NaN","logs":[]}}', clock));
  });

  it('ignora chiavi pericolose nei tombstone e nel merge', () => {
    const clock = createFixedClock(new Date(2026, 11, 6, 10, 0, 0));
    const now = clock.now();
    const raw = JSON.parse(`{"__proto__":${now},"constructor":${now},"prototype":${now},"sip-1":${now}}`);
    const cleaned = sanitizeTombstones(raw, clock);
    assert.deepEqual(Object.keys(cleaned), ['sip-1']);

    const merged = mergeHydrationData(
      { dailyGoal: 2500, logs: {}, deletedSipIds: raw },
      { dailyGoal: 2500, logs: {} },
      { clock, preferRemoteOnEmptyLocal: false }
    );
    assert.deepEqual(Object.keys(merged.deletedSipIds), ['sip-1']);
  });
});

describe('Security: Extreme Numeric Inputs', () => {
  it('gestisce negativi, zero, NaN, Infinity e numeri enormi senza corrompere stato o formattazione', () => {
    const storage = createMemoryStorageAdapter();
    const clock = createFixedClock(new Date(2026, 11, 6, 12, 0, 0));
    const store = createHydrationStore({ storage, clock });

    assert.equal(store.addDrink({ amountMl: 0, drinkId: 'water' }), null);
    assert.equal(store.addDrink({ amountMl: -250, drinkId: 'water' }), null);
    assert.equal(store.addDrink({ amountMl: NaN, drinkId: 'water' }), null);
    assert.equal(store.addDrink({ amountMl: Infinity, drinkId: 'water' }), null);
    assert.equal(store.addDrink({ amountMl: -Infinity, drinkId: 'water' }), null);
    assert.equal(store.getDayTotalMl(), 0);

    const huge = store.addDrink({ amountMl: 999999999, drinkId: 'water' });
    assert.equal(huge.amountMl, 10000);
    assert.equal(store.getDayTotalMl(), 10000);

    const prevGoal = store.getState().dailyGoal;
    assert.equal(store.setBaseDailyGoal(NaN), prevGoal);
    assert.equal(store.setBaseDailyGoal(Infinity), prevGoal);
    assert.equal(store.setBaseDailyGoal(-1000), 500);
    assert.equal(store.setBaseDailyGoal(1e12), 5000);

    assert.equal(Number.isFinite(calculateSmartGoal(NaN, 'active')), true);
    assert.equal(Number.isFinite(calculateSmartGoal(Infinity, 'moderate')), true);
    assert.equal(Number.isFinite(calculateSmartGoal(-90, 'light')), true);

    store.applySmartLifestyleGoal({ weightKg: NaN, activity: 'invalid' });
    assert.equal(Number.isFinite(store.getState().profile.weightKg), true);
    assert.equal(Number.isFinite(store.getState().dailyGoal), true);

    store.toggleTodayIntensityBonus(NaN);
    assert.equal(store.getState().logs['2026-12-06'].intensityBonusMl, 500);
    store.toggleTodayIntensityBonus(500); // toggle off
    store.toggleTodayIntensityBonus(1e9);
    assert.equal(store.getState().logs['2026-12-06'].intensityBonusMl, 2000);

    store.snoozeUrinePrompt(Infinity);
    store.snoozeUrinePrompt(NaN);
    store.snoozeUrinePrompt(-5);
    assert.equal(store.getDaysWindow(Infinity).days.length, 7);
    assert.equal(store.getDaysWindow(-10).days.length, 7);

    assert.equal(formatVolume(NaN, 'ml'), '0 ml');
    assert.equal(formatVolume(Infinity, 'ml'), '0 ml');
    assert.equal(formatVolume(-50, 'oz'), '0 fl oz');
  });
});

describe('Security: Auth Redirects, Logout Cleanup & In-Flight Write Blocking', () => {
  it('costruisce emailRedirectTo solo da origin http/https e mai da URL esterni/non validi', () => {
    assert.equal(getSafeAuthRedirectUrl({ origin: 'https://hydropopwatertracker.vercel.app' }), 'https://hydropopwatertracker.vercel.app');
    assert.equal(getSafeAuthRedirectUrl({ origin: 'http://localhost:3000' }), 'http://localhost:3000');
    assert.equal(getSafeAuthRedirectUrl({ origin: 'javascript:alert(1)' }), undefined);
    assert.equal(getSafeAuthRedirectUrl({ origin: 'null' }), undefined);
    assert.equal(getSafeAuthRedirectUrl(null), undefined);
  });

  it('imposta emailRedirectTo su window.location.origin in signUp e resetPasswordForEmail', async () => {
    const prevWindow = globalThis.window;
    globalThis.window = {
      location: { origin: 'https://hydropopwatertracker.vercel.app', pathname: '/some/path' },
      addEventListener() {}
    };

    try {
      const signUpCalls = [];
      const resetCalls = [];
      const fakeSupabase = {
        auth: {
          onAuthStateChange() {},
          async getSession() {
            return { data: { session: null }, error: null };
          },
          async signUp(args) {
            signUpCalls.push(args);
            return { data: { session: null }, error: null };
          },
          async resetPasswordForEmail(email, opts) {
            resetCalls.push({ email, opts });
            return { error: null };
          }
        }
      };

      const storage = createMemoryStorageAdapter();
      const clock = createFixedClock(new Date(2026, 11, 6, 12, 0, 0));
      const store = createHydrationStore({ storage, clock });
      const cloud = createCloudSyncManager({
        store,
        storage,
        loadSupabaseClient: async () => fakeSupabase
      });

      await assert.rejects(() => cloud.signUp({ email: 'user@example.com', password: 'password123' }));
      assert.equal(signUpCalls.length, 1);
      assert.equal(signUpCalls[0].options.emailRedirectTo, 'https://hydropopwatertracker.vercel.app');

      await cloud.sendPasswordReset('user@example.com');
      assert.equal(resetCalls.length, 1);
      assert.equal(resetCalls[0].opts.redirectTo, 'https://hydropopwatertracker.vercel.app');
    } finally {
      if (prevWindow === undefined) delete globalThis.window;
      else globalThis.window = prevWindow;
    }
  });

  it('blocca scritture cloud in corso o in coda quando l utente esegue logout', async () => {
    let resolveRemoteFetch;
    const upsertCalls = [];
    let signOutCalls = 0;

    const fakeSession = { user: { id: 'user-123', email: 'test@example.com' } };
    const fakeSupabase = {
      auth: {
        onAuthStateChange() {},
        async getSession() {
          return { data: { session: fakeSession }, error: null };
        },
        async signOut() {
          signOutCalls += 1;
          return { error: null };
        }
      },
      from() {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle() {
                    return new Promise((resolve) => {
                      resolveRemoteFetch = resolve;
                    });
                  }
                };
              }
            };
          },
          async upsert(payload) {
            upsertCalls.push(payload);
            return { error: null };
          }
        };
      }
    };

    const storage = createMemoryStorageAdapter({
      'sb-gubckaieeoaibfyqellz-auth-token': '{"access_token":"tok"}',
      hydropop_push_active: '1',
      hydropop_lang: 'it'
    });
    const clock = createFixedClock(new Date(2026, 11, 6, 12, 0, 0));
    const store = createHydrationStore({ storage, clock });
    store.addDrink({ amountMl: 250, drinkId: 'water' });

    const cloud = createCloudSyncManager({
      store,
      storage,
      loadSupabaseClient: async () => fakeSupabase
    });

    // Avvia una sync che rimane in attesa del fetch remoto
    const syncPromise = cloud.syncNow({ reason: 'manual' });
    await new Promise((r) => setTimeout(r, 10));

    // L'utente fa logout mentre il fetch è ancora in volo (senza pendingChanges)
    const logoutPromise = cloud.logout();
    // Ora il fetch remoto ritorna i dati del vecchio utente
    resolveRemoteFetch({
      data: {
        data: {
          dailyGoal: 3000,
          logs: {
            '2026-12-06': {
              totalMl: 500,
              sips: [{ id: 'remote-1', amountMl: 500, effectiveMl: 500, drinkId: 'water', label: 'Acqua', time: '10:00', timestamp: clock.now() }]
            }
          }
        }
      },
      error: null
    });

    const [syncResult] = await Promise.all([syncPromise, logoutPromise]);
    assert.equal(syncResult.ok, false);
    assert.equal(syncResult.reason, 'aborted');
    assert.equal(upsertCalls.length, 0);
    assert.equal(signOutCalls, 1);
    assert.equal(store.getDayTotalMl(), 0);
    assert.equal(storage.getItem(STORAGE_KEY), null);
    assert.equal(storage.getItem('sb-gubckaieeoaibfyqellz-auth-token'), null);
    assert.equal(storage.getItem('hydropop_push_active'), null);
    assert.equal(storage.getItem('hydropop_lang'), 'it');
  });

  it('wipeAllLocalData pulisce localStorage, sessionStorage e Cache API', async () => {
    const storage = createMemoryStorageAdapter({
      [STORAGE_KEY]: '{"dailyGoal":2500}',
      hydropop_push_active: '1',
      'sb-demo-auth-token': 'secret',
      hydropop_lang: 'en'
    });
    let sessionCleared = false;
    const deletedCaches = [];

    const prevSession = globalThis.sessionStorage;
    const prevCaches = globalThis.caches;
    globalThis.sessionStorage = {
      clear() {
        sessionCleared = true;
      }
    };
    globalThis.caches = {
      async keys() {
        return ['hydropop-v33', 'hydropop-fonts-v1'];
      },
      async delete(name) {
        deletedCaches.push(name);
        return true;
      }
    };

    try {
      wipeAllLocalData(storage);
      await new Promise((r) => setTimeout(r, 10));
      for (const k of ALL_STORAGE_KEYS) {
        assert.equal(storage.getItem(k), null);
      }
      assert.equal(storage.getItem('hydropop_push_active'), null);
      assert.equal(storage.getItem('sb-demo-auth-token'), null);
      assert.equal(storage.getItem('hydropop_lang'), 'en');
      assert.equal(sessionCleared, true);
      assert.deepEqual(deletedCaches, ['hydropop-v33', 'hydropop-fonts-v1']);
    } finally {
      if (prevSession === undefined) delete globalThis.sessionStorage;
      else globalThis.sessionStorage = prevSession;
      if (prevCaches === undefined) delete globalThis.caches;
      else globalThis.caches = prevCaches;
    }
  });
});

describe('Security & PWA Config Verification', () => {
  it('vercel.json include tutti gli header HTTP di sicurezza richiesti', () => {
    const vercel = JSON.parse(fs.readFileSync(path.join(repoRoot, 'vercel.json'), 'utf8'));
    const catchAll = vercel.headers.find((h) => h.source === '/(.*)');
    assert.ok(catchAll);
    const map = Object.fromEntries(catchAll.headers.map((h) => [h.key, h.value]));
    assert.equal(map['X-Content-Type-Options'], 'nosniff');
    assert.equal(map['X-Frame-Options'], 'DENY');
    assert.equal(map['Referrer-Policy'], 'strict-origin-when-cross-origin');
    assert.equal(
      map['Permissions-Policy'],
      'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()'
    );
    assert.equal(map['Strict-Transport-Security'], 'max-age=63072000; includeSubDomains; preload');
  });

  it('supabase/rls_policies.sql copre FORCE RLS, revoca anon e policy auth.uid() su tutte le tabelle', () => {
    const sql = fs.readFileSync(path.join(repoRoot, 'supabase/rls_policies.sql'), 'utf8');
    for (const table of ['public.user_hydration_data', 'public.push_subscriptions']) {
      assert.ok(sql.includes(`alter table if exists ${table} enable row level security;`));
      assert.ok(sql.includes(`alter table if exists ${table} force row level security;`));
      assert.ok(sql.includes(`revoke all on table ${table} from public, anon;`));
    }
    assert.ok(sql.includes('using ((select auth.uid()) = user_id)'));
    assert.ok(sql.includes('with check ((select auth.uid()) = user_id)'));
  });

  it('sw.js e src/app.js implementano aggiornamento automatico PWA sicuro', () => {
    const swCode = fs.readFileSync(path.join(repoRoot, 'sw.js'), 'utf8');
    const appCode = fs.readFileSync(path.join(repoRoot, 'src/app.js'), 'utf8');
    assert.ok(swCode.includes("cache: 'reload'"));
    assert.ok(swCode.includes('self.skipWaiting()'));
    assert.ok(swCode.includes('self.clients.claim()'));
    assert.ok(swCode.includes('candidate.origin === self.location.origin'));
    assert.ok(appCode.includes("updateViaCache: 'none'"));
    assert.ok(appCode.includes('controllerchange'));
    assert.ok(appCode.includes('swRegistration.update()'));
  });
});
