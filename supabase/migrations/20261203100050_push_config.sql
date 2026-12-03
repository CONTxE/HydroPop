-- Legge chiavi VAPID e segreto cron dal Vault. Solo service_role (le Edge Functions).
-- I valori NON stanno nel repo; si creano a mano:
--   select vault.create_secret('<public key>',  'vapid_public_key');
--   select vault.create_secret('<private key>', 'vapid_private_key');
--   select vault.create_secret('mailto:tu@esempio.com', 'vapid_subject');
--   select vault.create_secret('<random>',      'push_cron_secret');
create or replace function public.get_push_config()
returns table (vapid_public_key text, vapid_private_key text, vapid_subject text, cron_secret text)
language sql
security definer
set search_path = ''
as $$
  select
    (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_public_key' limit 1),
    (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_private_key' limit 1),
    (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_subject' limit 1),
    (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_secret' limit 1);
$$;

revoke all on function public.get_push_config() from public, anon, authenticated;
grant execute on function public.get_push_config() to service_role;
