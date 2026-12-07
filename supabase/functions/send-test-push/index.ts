// Invia subito una notifica di test ai dispositivi dell'utente loggato.
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import {
  adminClient,
  corsHeaders,
  isSafePushEndpoint,
  json,
  loadPushConfig,
  messagesFor,
  sendPush,
  type SubscriptionRow
} from '../_shared/push.ts';

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 3;
const userRequestTimestamps = new Map<string, number[]>();

function checkUserRateLimit(userId: string, nowMs = Date.now()): { allowed: boolean; retryAfterSec: number } {
  const prev = (userRequestTimestamps.get(userId) || []).filter((ts) => nowMs - ts < RATE_LIMIT_WINDOW_MS);
  if (prev.length >= RATE_LIMIT_MAX_REQUESTS) {
    const oldest = prev[0];
    const retryAfterSec = Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MS - (nowMs - oldest)) / 1000));
    userRequestTimestamps.set(userId, prev);
    return { allowed: false, retryAfterSec };
  }
  prev.push(nowMs);
  userRequestTimestamps.set(userId, prev);
  if (userRequestTimestamps.size > 1000) {
    for (const [uid, times] of userRequestTimestamps.entries()) {
      if (times.every((ts) => nowMs - ts >= RATE_LIMIT_WINDOW_MS)) {
        userRequestTimestamps.delete(uid);
      }
    }
  }
  return { allowed: true, retryAfterSec: 0 };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);

  const authHeader = req.headers.get('Authorization') || '';
  const bearerMatch = /^Bearer\s+([^\s]+)$/i.exec(authHeader.trim());
  if (!bearerMatch) return json({ error: 'unauthorized' }, 401);
  const accessToken = bearerMatch[1];

  const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false }
  });
  const { data: userData, error: userErr } = await userClient.auth.getUser(accessToken);
  if (userErr || !userData?.user) return json({ error: 'unauthorized' }, 401);
  const userId = userData.user.id;

  const rate = checkUserRateLimit(userId);
  if (!rate.allowed) {
    return new Response(JSON.stringify({ error: 'rate_limited', retryAfter: rate.retryAfterSec }), {
      status: 429,
      headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Retry-After': String(rate.retryAfterSec) }
    });
  }

  let endpoint: string | null = null;
  let delaySeconds = 0;
  try {
    const body = await req.json();
    if (body?.endpoint !== undefined && body?.endpoint !== null) {
      if (typeof body.endpoint !== 'string' || !isSafePushEndpoint(body.endpoint)) {
        return json({ error: 'invalid_endpoint' }, 400);
      }
      endpoint = body.endpoint;
    }
    const rawDelay = Number(body?.delaySeconds);
    delaySeconds = Number.isFinite(rawDelay) ? Math.min(30, Math.max(0, Math.round(rawDelay))) : 0;
  } catch {
    // body opzionale
  }

  const admin = adminClient();
  try {
    await loadPushConfig(admin);
  } catch (err) {
    console.error(err);
    return json({ error: 'push not configured' }, 500);
  }

  let query = admin
    .from('push_subscriptions')
    .select('id, user_id, endpoint, p256dh, auth, timezone, lang, last_sent_at')
    .eq('user_id', userId);
  if (endpoint) query = query.eq('endpoint', endpoint);
  const { data: subs, error } = await query;
  if (error) {
    console.error('[send-test-push] query failed', error.message);
    return json({ error: 'internal_error' }, 500);
  }
  if (!subs?.length) return json({ sent: 0, error: 'no_subscription' }, 404);

  const run = async () => {
    if (delaySeconds) await new Promise((r) => setTimeout(r, delaySeconds * 1000));
    let sent = 0;
    const gone: string[] = [];
    for (const sub of subs as SubscriptionRow[]) {
      const msg = messagesFor(sub.lang);
      const result = await sendPush(sub, { title: msg.testTitle, body: msg.testBody, tag: 'hydration-test', url: './' });
      if (result === 'sent') sent += 1;
      else if (result === 'gone') gone.push(sub.id);
    }
    if (gone.length) await admin.from('push_subscriptions').delete().in('id', gone);
    return { sent, removed: gone.length };
  };

  // Con ritardo rispondiamo subito e inviamo in background: l'utente può chiudere l'app.
  if (delaySeconds) {
    const task = run().catch((err) => console.error('[push] delayed test failed', err));
    // deno-lint-ignore no-explicit-any
    (globalThis as any).EdgeRuntime?.waitUntil(task);
    return json({ scheduled: subs.length, delaySeconds });
  }
  const res = await run();
  return json(res, res.sent ? 200 : 502);
});
