-- SQ-64 (AC5): only a user with Pro access can write public.reminder_settings with their own session.
-- has_pro_access() applies the same rule as hasProAccess in src/lib/subscription.ts for the signed-in
-- user: pro plan and active (a pending cancellation counts until cancel_at or current_period_end),
-- or past_due inside 7 days of past_due_since (updated_at when it is null).
-- Every existing policy on the table is replaced. Reads stay limited to the owner's own row.
-- Writes by service_role and by security definer triggers (signup default row) are not affected.

create or replace function public.has_pro_access()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.subscription s
    where s.user_id = auth.uid()
      and s.plan = 'pro'
      and (
        (
          s.status = 'active'
          and (
            not (coalesce(s.cancel_at_period_end, false) or s.cancel_at is not null)
            or now() < coalesce(s.cancel_at, s.current_period_end)
          )
        )
        or (
          s.status = 'past_due'
          and now() < coalesce(s.past_due_since, s.updated_at) + interval '7 days'
        )
      )
  );
$$;

revoke all on function public.has_pro_access() from public, anon;
grant execute on function public.has_pro_access() to authenticated, service_role;

alter table public.reminder_settings enable row level security;

do $$
declare
  p record;
begin
  for p in
    select policyname from pg_policies where schemaname = 'public' and tablename = 'reminder_settings'
  loop
    execute format('drop policy %I on public.reminder_settings', p.policyname);
  end loop;
end;
$$;

create policy reminder_settings_select_own on public.reminder_settings
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy reminder_settings_insert_pro on public.reminder_settings
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.has_pro_access()));

create policy reminder_settings_update_pro on public.reminder_settings
  for update to authenticated
  using (user_id = (select auth.uid()) and (select public.has_pro_access()))
  with check (user_id = (select auth.uid()) and (select public.has_pro_access()));

create policy reminder_settings_delete_pro on public.reminder_settings
  for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.has_pro_access()));

revoke insert, update, delete, truncate, trigger, references on public.reminder_settings from anon;
revoke truncate, trigger, references on public.reminder_settings from authenticated;
