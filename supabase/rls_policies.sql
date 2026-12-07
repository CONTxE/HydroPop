-- Idempotent Row-Level Security (RLS) & privilege hardening script for all HydroPop Supabase tables.
-- Tables verified against src/cloudSync.js, src/push.js, supabase/migrations/*, and supabase/functions/*.
-- Safe to run repeatedly in the Supabase SQL Editor.

-- ============================================================================
-- 1. public.user_hydration_data (user column: user_id uuid)
-- ============================================================================
alter table if exists public.user_hydration_data enable row level security;
alter table if exists public.user_hydration_data force row level security;

revoke all on table public.user_hydration_data from public, anon;
grant select, insert, update, delete on table public.user_hydration_data to authenticated;

drop policy if exists "hydration_select_own" on public.user_hydration_data;
create policy "hydration_select_own" on public.user_hydration_data
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "hydration_insert_own" on public.user_hydration_data;
create policy "hydration_insert_own" on public.user_hydration_data
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "hydration_update_own" on public.user_hydration_data;
create policy "hydration_update_own" on public.user_hydration_data
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "hydration_delete_own" on public.user_hydration_data;
create policy "hydration_delete_own" on public.user_hydration_data
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================================
-- 2. public.push_subscriptions (user column: user_id uuid)
-- ============================================================================
alter table if exists public.push_subscriptions enable row level security;
alter table if exists public.push_subscriptions force row level security;

revoke all on table public.push_subscriptions from public, anon;
grant select, insert, update, delete on table public.push_subscriptions to authenticated;

drop policy if exists "push_select_own" on public.push_subscriptions;
create policy "push_select_own" on public.push_subscriptions
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "push_insert_own" on public.push_subscriptions;
create policy "push_insert_own" on public.push_subscriptions
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "push_update_own" on public.push_subscriptions;
create policy "push_update_own" on public.push_subscriptions
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "push_delete_own" on public.push_subscriptions;
create policy "push_delete_own" on public.push_subscriptions
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================================
-- 3. RPC Function Execute Privileges (revoke public & anon)
-- ============================================================================
do $$
begin
  if to_regprocedure('public.upsert_push_subscription(text,text,text,text,text,text)') is not null then
    revoke all on function public.upsert_push_subscription(text, text, text, text, text, text) from public, anon;
    grant execute on function public.upsert_push_subscription(text, text, text, text, text, text) to authenticated;
  end if;

  if to_regprocedure('public.delete_own_account()') is not null then
    revoke all on function public.delete_own_account() from public, anon;
    grant execute on function public.delete_own_account() to authenticated;
  end if;

  if to_regprocedure('public.get_push_config()') is not null then
    revoke all on function public.get_push_config() from public, anon, authenticated;
    grant execute on function public.get_push_config() to service_role;
  end if;
end
$$;
