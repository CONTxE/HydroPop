-- Web Push: una riga per dispositivo/browser iscritto.
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  timezone text not null default 'UTC',
  lang text not null default 'en',
  user_agent text,
  last_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_id_idx on public.push_subscriptions(user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "push_select_own" on public.push_subscriptions;
create policy "push_select_own" on public.push_subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "push_delete_own" on public.push_subscriptions;
create policy "push_delete_own" on public.push_subscriptions
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Insert/update solo via RPC: lo stesso endpoint può passare da un account all'altro
-- sullo stesso dispositivo, cosa che una policy RLS di update non permetterebbe.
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
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  if p_endpoint is null or p_endpoint !~ '^https://' or length(p_endpoint) > 1024 then
    raise exception 'invalid endpoint';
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
