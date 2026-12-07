// Logica condivisa per le Edge Functions push di HydroPop.
import webpush from 'npm:web-push@3.6.7';
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.49.4';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
  });
}

export function adminClient(): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

export type PushConfig = {
  vapidPublicKey: string;
  vapidPrivateKey: string;
  vapidSubject: string;
  cronSecret: string;
};

// Le chiavi stanno nel Vault (o, in alternativa, nei secret della funzione).
export async function loadPushConfig(admin: SupabaseClient): Promise<PushConfig> {
  const env = (k: string) => Deno.env.get(k) || '';
  let cfg: PushConfig = {
    vapidPublicKey: env('VAPID_PUBLIC_KEY'),
    vapidPrivateKey: env('VAPID_PRIVATE_KEY'),
    vapidSubject: env('VAPID_SUBJECT'),
    cronSecret: env('CRON_SECRET')
  };
  if (!cfg.vapidPrivateKey || !cfg.vapidPublicKey || !cfg.cronSecret) {
    const { data, error } = await admin.rpc('get_push_config');
    if (error) throw new Error(`get_push_config: ${error.message}`);
    const row = (Array.isArray(data) ? data[0] : data) || {};
    cfg = {
      vapidPublicKey: cfg.vapidPublicKey || row.vapid_public_key || '',
      vapidPrivateKey: cfg.vapidPrivateKey || row.vapid_private_key || '',
      vapidSubject: cfg.vapidSubject || row.vapid_subject || '',
      cronSecret: cfg.cronSecret || row.cron_secret || ''
    };
  }
  if (!cfg.vapidPublicKey || !cfg.vapidPrivateKey) throw new Error('VAPID keys missing');
  webpush.setVapidDetails(cfg.vapidSubject || 'https://hydropopwatertracker.vercel.app', cfg.vapidPublicKey, cfg.vapidPrivateKey);
  return cfg;
}

export type SubscriptionRow = {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  timezone: string;
  lang: string;
  last_sent_at: string | null;
};

export type PushPayload = { title: string; body: string; tag: string; url: string };

export function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const bufA = enc.encode(a);
  const bufB = enc.encode(b);
  const maxLen = Math.max(bufA.length, bufB.length);
  let diff = bufA.length ^ bufB.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (bufA[i] ?? 0) ^ (bufB[i] ?? 0);
  }
  return diff === 0;
}

function isPrivateOrLocalIpv4(host: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  const [a, b, c, d] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  if ([a, b, c, d].some((n) => n < 0 || n > 255)) return true;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

/**
 * Validazione anti-SSRF per endpoint Web Push:
 * consente solo URL HTTPS pubblici su porta standard senza credenziali né indirizzi locali/privati.
 */
export function isSafePushEndpoint(rawUrl: unknown): boolean {
  if (typeof rawUrl !== 'string' || rawUrl.length === 0 || rawUrl.length > 1024) return false;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  if (parsed.username !== '' || parsed.password !== '') return false;
  if (parsed.port !== '' && parsed.port !== '443') return false;

  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (!host || !host.includes('.')) return false;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.arpa')
  ) {
    return false;
  }
  // Rifiuta indirizzi IPv6 (inclusi ::1, fc00::/7, fe80::/10, IPv4-mapped ::ffff:...) e IPv4 privati/locali.
  if (host.startsWith('[') || host.includes(':')) return false;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    return !isPrivateOrLocalIpv4(host);
  }
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(host);
}

// Ritorna 'sent', 'gone' (iscrizione scaduta o non valida, da cancellare) o 'error'.
export async function sendPush(sub: SubscriptionRow, payload: PushPayload): Promise<'sent' | 'gone' | 'error'> {
  if (!isSafePushEndpoint(sub.endpoint)) {
    console.warn('[push] blocked unsafe push endpoint');
    return 'gone';
  }
  try {
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(payload),
      { TTL: 60 * 60, urgency: 'normal', topic: payload.tag.slice(0, 32) }
    );
    return 'sent';
  } catch (err) {
    const code = (err as { statusCode?: number })?.statusCode;
    if (code === 404 || code === 410) return 'gone';
    console.error('[push] send failed', code, (err as Error)?.message);
    return 'error';
  }
}

// ---------- Calcolo ritmo (stessa logica di src/state.js) ----------

function parseTimeMinutes(hhmm: unknown, fallback: number): number {
  if (typeof hhmm !== 'string') return fallback;
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) return fallback;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return fallback;
  return h * 60 + min;
}

export function localParts(now: Date, timeZone: string): { dateKey: string; minutes: number } {
  let fmt: Intl.DateTimeFormat;
  try {
    fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    });
  } catch {
    return localParts(now, 'UTC');
  }
  const p = Object.fromEntries(fmt.formatToParts(now).map((x) => [x.type, x.value]));
  return { dateKey: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

function awakeWindow(settings: Record<string, unknown>, nowMin: number) {
  const wake = parseTimeMinutes(settings?.wakeTime, 7 * 60 + 30);
  const sleep = parseTimeMinutes(settings?.sleepTime, 23 * 60);
  if (sleep > wake) {
    if (nowMin < wake || nowMin >= sleep) return { inWindow: false, elapsed: -1, span: sleep - wake };
    return { inWindow: true, elapsed: nowMin - wake, span: sleep - wake };
  }
  const span = 24 * 60 - wake + sleep;
  if (nowMin >= wake) return { inWindow: true, elapsed: nowMin - wake, span };
  if (nowMin < sleep) return { inWindow: true, elapsed: 24 * 60 - wake + nowMin, span };
  return { inWindow: false, elapsed: -1, span };
}

const MIN_BASE_GOAL = 1000;

// deno-lint-ignore no-explicit-any
export function computePace(data: any, now: Date, timeZone: string) {
  const { dateKey, minutes } = localParts(now, timeZone);
  const settings = data?.settings || {};
  const entry = data?.logs?.[dateKey];

  const rawGoalOverride = Number(entry?.goalOverrideMl);
  const rawGoalSnap = Number(entry?.goalMl);
  const rawDailyGoal = Number(data?.dailyGoal);
  let base: number;
  if (entry && Number.isFinite(rawGoalOverride) && rawGoalOverride >= MIN_BASE_GOAL) {
    base = Math.min(6000, Math.round(rawGoalOverride));
  } else if (entry && Number.isFinite(rawGoalSnap) && rawGoalSnap >= MIN_BASE_GOAL) {
    base = Math.min(6000, Math.round(rawGoalSnap));
  } else if (Number.isFinite(rawDailyGoal) && rawDailyGoal >= MIN_BASE_GOAL) {
    base = Math.min(5000, Math.round(rawDailyGoal));
  } else {
    base = 2500;
  }
  const rawBonus = Number(entry?.intensityBonusMl);
  const bonus = entry && Number.isFinite(rawBonus) && rawBonus > 0 ? Math.min(2000, Math.round(rawBonus)) : 0;
  const goalMl = base + bonus;

  let totalMl = 0;
  if (entry && typeof entry.totalMl === 'number' && Number.isFinite(entry.totalMl) && entry.totalMl >= 0) {
    totalMl = Math.min(50000, entry.totalMl);
  } else if (entry && Array.isArray(entry.sips)) {
    for (const s of entry.sips) {
      const v = Number(s?.effectiveMl ?? s?.amountMl ?? 0);
      if (Number.isFinite(v) && v > 0) totalMl += Math.min(10000, v);
    }
  }

  if (totalMl >= goalMl) return { status: 'reached' as const, behindMl: 0 };
  const win = awakeWindow(settings, minutes);
  if (!win.inWindow || win.span < 60 || win.elapsed < 30) return { status: 'outside' as const, behindMl: 0 };
  const fraction = Math.min(1, Math.max(0, win.elapsed / win.span));
  const expectedMl = Math.round((goalMl * fraction) / 50) * 50;
  const behindMl = Math.max(0, expectedMl - totalMl);
  return { status: behindMl >= 150 ? ('behind' as const) : ('on-track' as const), behindMl };
}

// ---------- Testi ----------

const MESSAGES: Record<string, { title: string; body: string; testTitle: string; testBody: string }> = {
  it: {
    title: 'HydroPop · Promemoria idratazione',
    body: "Sei indietro di {behind} sul ritmo di oggi. Bevi un bicchiere d'acqua!",
    testTitle: 'HydroPop · Notifica di test',
    testBody: 'Funziona! Riceverai i promemoria anche ad app chiusa.'
  },
  en: {
    title: 'HydroPop · Hydration reminder',
    body: "You are {behind} behind today's pace. Have a glass of water!",
    testTitle: 'HydroPop · Test notification',
    testBody: "It works! You'll get reminders even when the app is closed."
  },
  es: {
    title: 'HydroPop · Recordatorio de hidratación',
    body: 'Llevas {behind} de retraso hoy. ¡Bebe un vaso de agua!',
    testTitle: 'HydroPop · Notificación de prueba',
    testBody: '¡Funciona! Recibirás recordatorios incluso con la app cerrada.'
  },
  pt: {
    title: 'HydroPop · Lembrete de hidratação',
    body: 'Você está {behind} atrás do ritmo de hoje. Beba um copo de água!',
    testTitle: 'HydroPop · Notificação de teste',
    testBody: 'Funciona! Você receberá lembretes mesmo com o app fechado.'
  },
  fr: {
    title: "HydroPop · Rappel d'hydratation",
    body: "Vous avez {behind} de retard sur le rythme du jour. Buvez un verre d'eau !",
    testTitle: 'HydroPop · Notification de test',
    testBody: "Ça marche ! Vous recevrez des rappels même quand l'app est fermée."
  },
  zh: {
    title: 'HydroPop · 补水提醒',
    body: '你比今天的进度落后 {behind}。喝杯水吧！',
    testTitle: 'HydroPop · 测试通知',
    testBody: '成功了！即使应用关闭，你也会收到提醒。'
  }
};

export function messagesFor(lang: string) {
  return MESSAGES[lang] || MESSAGES.en;
}

export function formatVolume(ml: number, unit: unknown, lang: string): string {
  if (unit === 'oz') {
    const oz = Math.round((ml / 29.5735) * 10) / 10;
    return `${oz.toLocaleString(lang, { maximumFractionDigits: 1 })} fl oz`;
  }
  return `${Math.round(ml).toLocaleString(lang)} ml`;
}
