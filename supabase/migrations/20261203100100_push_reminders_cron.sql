-- Ogni 10 minuti chiama la Edge Function send-reminders.
-- Prima di applicarla salva il segreto nel Vault (stesso valore del secret CRON_SECRET della funzione):
--   select vault.create_secret('<valore>', 'push_cron_secret');
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('hydropop-send-reminders')
where exists (select 1 from cron.job where jobname = 'hydropop-send-reminders');

select cron.schedule(
  'hydropop-send-reminders',
  '*/10 * * * *',
  $$
  select net.http_post(
    url := 'https://gubckaieeoaibfyqellz.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_secret' limit 1)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);
