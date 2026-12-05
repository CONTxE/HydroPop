-- Idempotent Row-Level Security (RLS) policies for all HydroPop Supabase tables.
-- Tables verified against src/cloudSync.js, src/push.js, and supabase/functions/*.

-- 1. public.user_hydration_data (user column: user_id uuid)
alter table if exists public.user_hydration_data enable row level security;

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

-- 2. public.push_subscriptions (user column: user_id uuid)
alter table if exists public.push_subscriptions enable row level security;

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
