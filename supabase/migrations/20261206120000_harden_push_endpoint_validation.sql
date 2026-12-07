-- Difesa in profondità SSRF per upsert_push_subscription:
-- rifiuta credenziali nell'URL, porte non standard, host locali/privati e IP interni.
create or replace function public.upsert_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_timezone text,
  p_lang text,
  p_user_agent text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  host_part text;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;

  if p_endpoint is null
     or p_endpoint !~ '^https://[^/\s@]+'
     or length(p_endpoint) > 1024
     or position('@' in split_part(substring(p_endpoint from 9), '/', 1)) > 0
  then
    raise exception 'invalid endpoint';
  end if;

  -- Estrae l'autorità (host[:port]) e verifica che non sia un indirizzo locale/privato o con porta esplicita diversa da 443.
  host_part := lower(split_part(substring(p_endpoint from 9), '/', 1));
  if host_part ~ ':\d+$' then
    if host_part !~ ':443$' then
      raise exception 'invalid endpoint port';
    end if;
    host_part := regexp_replace(host_part, ':443$', '');
  end if;

  if host_part = ''
     or host_part = 'localhost'
     or host_part like '%.localhost'
     or host_part like '%.local'
     or host_part like '%.internal'
     or host_part like '[%'
     or host_part ~ '^\d+$'
     or host_part ~ '^0x[0-9a-f]+$'
     or host_part ~ '^0\.'
     or host_part ~ '^127\.'
     or host_part ~ '^10\.'
     or host_part ~ '^192\.168\.'
     or host_part ~ '^169\.254\.'
     or host_part ~ '^172\.(1[6-9]|2[0-9]|3[0-1])\.'
     or host_part ~ '^100\.(6[4-9]|[7-9][0-9]|1[0-1][0-9]|12[0-7])\.'
     or host_part !~ '^[a-z0-9.-]+\.[a-z]{2,}$'
  then
    raise exception 'disallowed endpoint host';
  end if;

  if length(coalesce(p_p256dh, '')) not between 40 and 200 or length(coalesce(p_auth, '')) not between 10 and 64 then
    raise exception 'invalid keys';
  end if;

  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, timezone, lang, user_agent, updated_at)
  values (
    uid,
    p_endpoint,
    p_p256dh,
    p_auth,
    left(coalesce(nullif(p_timezone, ''), 'UTC'), 64),
    left(coalesce(nullif(p_lang, ''), 'en'), 8),
    left(p_user_agent, 300),
    now()
  )
  on conflict (endpoint) do update set
    user_id = excluded.user_id,
    p256dh = excluded.p256dh,
    auth = excluded.auth,
    timezone = excluded.timezone,
    lang = excluded.lang,
    user_agent = excluded.user_agent,
    updated_at = now();
end;
$$;

revoke all on function public.upsert_push_subscription(text, text, text, text, text, text) from public, anon;
grant execute on function public.upsert_push_subscription(text, text, text, text, text, text) to authenticated;
