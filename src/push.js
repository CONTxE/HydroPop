/**
 * Web Push: permesso, PushSubscription via Service Worker e registrazione su Supabase.
 * I promemoria veri partono dal server (Edge Function send-reminders), così arrivano
 * anche con l'app chiusa. Qui gestiamo solo iscrizione, disiscrizione e test.
 */

import { getLanguage } from './i18n.js';
import { getSupabaseClient } from './supabaseClient.js';

export const VAPID_PUBLIC_KEY =
  'BDG-37ZvWwdvcOsg1ELEsdnFnrRPHOy5ledhDmz2bTKP1Le4-TUxyUOjkNT_6vlvK6Pqp1qHt0KTUtTK0r3kw9k';

export const PUSH_ACTIVE_KEY = 'hydropop_push_active';

function urlBase64ToUint8Array(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export function isIos() {
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isStandalone() {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

export function isPushSupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function setActiveFlag(active) {
  try {
    if (active) localStorage.setItem(PUSH_ACTIVE_KEY, '1');
    else localStorage.removeItem(PUSH_ACTIVE_KEY);
  } catch {
    // storage non disponibile
  }
}

export function isPushFlagActive() {
  try {
    return localStorage.getItem(PUSH_ACTIVE_KEY) === '1';
  } catch {
    return false;
  }
}

async function getRegistration() {
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) return navigator.serviceWorker.ready;
  await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
  return navigator.serviceWorker.ready;
}

/**
 * Stato attuale: 'unsupported' | 'needs-install' | 'denied' | 'default' | 'granted-unsubscribed' | 'subscribed'
 */
export async function getPushStatus() {
  if (isIos() && !isStandalone()) return 'needs-install';
  if (!isPushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission === 'default') return 'default';
  try {
    const reg = await getRegistration();
    const sub = await reg.pushManager.getSubscription();
    return sub ? 'subscribed' : 'granted-unsubscribed';
  } catch {
    return 'granted-unsubscribed';
  }
}

async function saveSubscription(sub) {
  const supabase = await getSupabaseClient();
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData?.session?.user?.id) {
    throw new Error('not authenticated');
  }
  const json = sub.toJSON();
  const { error } = await supabase.rpc('upsert_push_subscription', {
    p_endpoint: json.endpoint,
    p_p256dh: json.keys?.p256dh,
    p_auth: json.keys?.auth,
    p_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    p_lang: getLanguage(),
    p_user_agent: navigator.userAgent.slice(0, 300)
  });
  if (error) throw error;
}

/**
 * Da chiamare DIRETTAMENTE nel click dell'utente: su iOS requestPermission
 * deve partire dentro il gesto, prima di altri await.
 * Ritorna { ok, reason } con reason: 'unsupported' | 'needs-install' | 'denied' | 'error'.
 */
export async function enablePush() {
  if (isIos() && !isStandalone()) return { ok: false, reason: 'needs-install' };
  if (!isPushSupported()) return { ok: false, reason: 'unsupported' };

  const permission =
    Notification.permission === 'default'
      ? await Notification.requestPermission().catch(() => 'denied')
      : Notification.permission;
  if (permission !== 'granted') return { ok: false, reason: 'denied' };

  try {
    const reg = await getRegistration();
    const appKey = urlBase64ToUint8Array(VAPID_PUBLIC_KEY);
    let sub = await reg.pushManager.getSubscription();
    // Se la chiave VAPID è cambiata, l'iscrizione vecchia non funziona più.
    const oldKey = sub?.options?.applicationServerKey;
    if (sub && oldKey && new Uint8Array(oldKey).toString() !== appKey.toString()) {
      await sub.unsubscribe().catch(() => {});
      sub = null;
    }
    if (!sub) {
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: appKey });
    }
    await saveSubscription(sub);
    setActiveFlag(true);
    return { ok: true };
  } catch (err) {
    console.warn('[HydroPop push] subscribe failed', err);
    return { ok: false, reason: 'error', error: err };
  }
}

/** Rinnova la riga sul server (fuso orario, lingua, endpoint ruotato). Silenzioso. */
export async function refreshPushSubscription() {
  if (!isPushSupported() || Notification.permission !== 'granted') {
    setActiveFlag(false);
    return false;
  }
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) {
      setActiveFlag(false);
      return false;
    }
    await saveSubscription(sub);
    setActiveFlag(true);
    return true;
  } catch {
    return false;
  }
}

/** Da chiamare prima del logout: toglie il dispositivo dal server e annulla l'iscrizione. */
export async function disablePush() {
  setActiveFlag(false);
  if (!isPushSupported()) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    try {
      const supabase = await getSupabaseClient();
      const { data } = await supabase.auth.getSession();
      const userId = data?.session?.user?.id;
      if (userId) {
        await supabase
          .from('push_subscriptions')
          .delete()
          .eq('user_id', userId)
          .eq('endpoint', sub.endpoint);
      }
    } catch {
      // offline: la riga verrà rimossa al primo invio fallito (410)
    }
    await sub.unsubscribe().catch(() => {});
  } catch {
    // ignore
  }
}

export function canShowLocalNotification() {
  if (isIos() && !isStandalone()) return false;
  return 'Notification' in window && 'serviceWorker' in navigator && Notification.permission !== 'denied';
}

/**
 * Test locale: niente server, controlla solo permesso + Service Worker + visualizzazione.
 * Da chiamare dentro il click (requestPermission è il primo await).
 */
export async function showLocalTestNotification(title, body) {
  if (isIos() && !isStandalone()) return { ok: false, reason: 'needs-install' };
  if (!('Notification' in window) || !('serviceWorker' in navigator)) return { ok: false, reason: 'unsupported' };
  const permission =
    Notification.permission === 'default'
      ? await Notification.requestPermission().catch(() => 'denied')
      : Notification.permission;
  if (permission !== 'granted') return { ok: false, reason: 'denied' };
  try {
    const reg = await getRegistration();
    await reg.showNotification(title, {
      body,
      icon: './icons/icon-192.png',
      badge: './icons/badge-96.png',
      tag: 'hydration-local-test',
      vibrate: [200, 100, 200],
      data: { url: './' }
    });
    return { ok: true };
  } catch (err) {
    console.warn('[HydroPop push] local test failed', err);
    return { ok: false, reason: 'error' };
  }
}

/** Test dal server. Con delaySeconds > 0 la push parte dopo: puoi chiudere l'app. */
export async function sendTestPush({ delaySeconds = 0 } = {}) {
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  const supabase = await getSupabaseClient();
  const { data, error } = await supabase.functions.invoke('send-test-push', {
    body: { endpoint: sub?.endpoint || null, delaySeconds }
  });
  if (error) throw error;
  return data;
}
