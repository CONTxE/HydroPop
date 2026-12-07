// Chiamata da pg_cron ogni 10 minuti. Invia un promemoria push a chi è indietro sul ritmo.
import {
  adminClient,
  computePace,
  formatVolume,
  json,
  loadPushConfig,
  messagesFor,
  sendPush,
  timingSafeEqual,
  type SubscriptionRow
} from '../_shared/push.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);

  const admin = adminClient();
  let cfg;
  try {
    cfg = await loadPushConfig(admin);
  } catch (err) {
    console.error(err);
    return json({ error: 'push not configured' }, 500);
  }
  const providedSecret = req.headers.get('x-cron-secret') || '';
  if (!cfg.cronSecret || !timingSafeEqual(providedSecret, cfg.cronSecret)) {
    return json({ error: 'unauthorized' }, 401);
  }

  const { data: subs, error: subsErr } = await admin
    .from('push_subscriptions')
    .select('id, user_id, endpoint, p256dh, auth, timezone, lang, last_sent_at');
  if (subsErr) {
    console.error('[send-reminders] subs query failed', subsErr.message);
    return json({ error: 'internal_error' }, 500);
  }
  if (!subs?.length) return json({ checked: 0, sent: 0 });

  const userIds = [...new Set(subs.map((s) => s.user_id))];
  const { data: rows, error: dataErr } = await admin
    .from('user_hydration_data')
    .select('user_id, data')
    .in('user_id', userIds);
  if (dataErr) {
    console.error('[send-reminders] hydration query failed', dataErr.message);
    return json({ error: 'internal_error' }, 500);
  }
  const dataByUser = new Map((rows || []).map((r) => [r.user_id, r.data]));

  const now = new Date();
  let sent = 0;
  const gone: string[] = [];
  const sentIds: string[] = [];

  await Promise.all(
    (subs as SubscriptionRow[]).map(async (sub) => {
      const data = dataByUser.get(sub.user_id);
      if (!data || data.settings?.smartReminders === false) return;

      const rawInterval = Number(data.settings?.intervalMinutes);
      const intervalMin = Number.isFinite(rawInterval) ? Math.min(1440, Math.max(60, rawInterval)) : 90;
      const lastMs = sub.last_sent_at ? Date.parse(sub.last_sent_at) : 0;
      // 2 minuti di tolleranza: il cron gira ogni 10 e non deve "saltare" un giro.
      if (Number.isFinite(lastMs) && now.getTime() - lastMs < (intervalMin - 2) * 60_000) return;

      const pace = computePace(data, now, sub.timezone);
      if (pace.status !== 'behind') return;

      const msg = messagesFor(sub.lang);
      const behind = formatVolume(pace.behindMl, data.settings?.unit, sub.lang);
      const result = await sendPush(sub, {
        title: msg.title,
        body: msg.body.replace('{behind}', behind),
        tag: 'hydration-reminder',
        url: './'
      });
      if (result === 'sent') {
        sent += 1;
        sentIds.push(sub.id);
      } else if (result === 'gone') {
        gone.push(sub.id);
      }
    })
  );

  if (sentIds.length) {
    await admin.from('push_subscriptions').update({ last_sent_at: now.toISOString() }).in('id', sentIds);
  }
  if (gone.length) {
    await admin.from('push_subscriptions').delete().in('id', gone);
  }

  return json({ checked: subs.length, sent, removed: gone.length });
});
