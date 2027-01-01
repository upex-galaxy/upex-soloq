-- SQ-62: pause the automatic reminders of one invoice.
-- invoice_reminder_pauses holds one row per paused invoice, with an optional private note
-- (at most 200 characters). It is separate from invoices on purpose: the invoice notes and the
-- invoice row are read by the PDF and the reminder email, and this note must never reach them.
-- A stored pause survives register and revert of a payment, Pro access ending and reminders
-- being turned off and on, because none of those paths touches this table.
-- Authenticated users can only read their own rows. They cannot write the table directly: the
-- only way in is pause_invoice_reminders / resume_invoice_reminders, which require the signed-in
-- owner, Pro access (has_pro_access, SQ-64) and, for a pause, a sent or overdue invoice without a
-- payment. Both lock the invoice row, the same lock reserve_invoice_reminder takes, so a pause
-- and a reservation are serialised: a pause saved before the reservation stops that reminder,
-- and one saved after it lets the email already being sent go out.
-- reserve_invoice_reminder keeps its signature and gains one check: a paused invoice is never reserved.
-- Additive: the currently deployed code does not read the table and keeps working unchanged.
-- Revert: restore reserve_invoice_reminder(uuid, date) from 20261230120000_sq59_invoice_reminder_dispatch.sql,
--         then drop function public.resume_invoice_reminders(uuid);
--         drop function public.pause_invoice_reminders(uuid, text);
--         drop table public.invoice_reminder_pauses;

create table if not exists public.invoice_reminder_pauses (
  invoice_id uuid primary key references public.invoices(id) on delete cascade,
  user_id uuid not null,
  note text,
  created_at timestamptz not null default now(),
  constraint invoice_reminder_pauses_note_valid
    check (note is null or (char_length(note) <= 200 and note !~ '^\s*$'))
);

create index if not exists invoice_reminder_pauses_user_idx
  on public.invoice_reminder_pauses (user_id);

alter table public.invoice_reminder_pauses enable row level security;

do $$
declare
  p record;
begin
  for p in
    select policyname from pg_policies where schemaname = 'public' and tablename = 'invoice_reminder_pauses'
  loop
    execute format('drop policy %I on public.invoice_reminder_pauses', p.policyname);
  end loop;
end;
$$;

create policy invoice_reminder_pauses_select_own on public.invoice_reminder_pauses
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.invoice_reminder_pauses from public, anon, authenticated;
grant select on public.invoice_reminder_pauses to authenticated;
grant select, insert, update, delete on public.invoice_reminder_pauses to service_role;

create or replace function public.pause_invoice_reminders(p_invoice_id uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_inv public.invoices%rowtype;
  v_note text;
begin
  if v_uid is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  if not public.has_pro_access() then
    raise exception 'pro_required' using errcode = '42501';
  end if;

  select * into v_inv
  from public.invoices
  where id = p_invoice_id and user_id = v_uid and deleted_at is null
  for update;
  if not found then
    raise exception 'invoice_not_found' using errcode = 'P0002';
  end if;

  if v_inv.status not in ('sent', 'overdue')
    or exists (
      select 1 from public.payments p
      where p.invoice_id = p_invoice_id and p.deleted_at is null
    ) then
    raise exception 'invoice_status' using errcode = 'P0001';
  end if;

  v_note := case when p_note is null or p_note ~ '^\s*$' then null else p_note end;
  if v_note is not null and char_length(v_note) > 200 then
    raise exception 'note_too_long' using errcode = 'P0001';
  end if;

  insert into public.invoice_reminder_pauses (invoice_id, user_id, note)
  values (p_invoice_id, v_uid, v_note)
  on conflict (invoice_id) do nothing;
end;
$$;

create or replace function public.resume_invoice_reminders(p_invoice_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_deleted integer;
begin
  if v_uid is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  if not public.has_pro_access() then
    raise exception 'pro_required' using errcode = '42501';
  end if;

  perform 1
  from public.invoices
  where id = p_invoice_id and user_id = v_uid and deleted_at is null
  for update;
  if not found then
    raise exception 'invoice_not_found' using errcode = 'P0002';
  end if;

  delete from public.invoice_reminder_pauses
  where invoice_id = p_invoice_id and user_id = v_uid;
  get diagnostics v_deleted = row_count;
  return v_deleted > 0;
end;
$$;

revoke all on function public.pause_invoice_reminders(uuid, text) from public, anon;
revoke all on function public.resume_invoice_reminders(uuid) from public, anon;
grant execute on function public.pause_invoice_reminders(uuid, text) to authenticated;
grant execute on function public.resume_invoice_reminders(uuid) to authenticated;

create or replace function public.reserve_invoice_reminder(p_invoice_id uuid, p_today date)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv public.invoices%rowtype;
  v_set public.reminder_settings%rowtype;
  v_email text;
  v_freq integer;
  v_max integer;
  v_count integer;
  v_last date;
  v_id uuid;
begin
  select * into v_inv from public.invoices where id = p_invoice_id for update;
  if not found
    or v_inv.deleted_at is not null
    or v_inv.status not in ('sent', 'overdue')
    or v_inv.due_date >= p_today then
    return null;
  end if;

  if exists (
    select 1 from public.invoice_reminder_pauses z where z.invoice_id = p_invoice_id
  ) then
    return null;
  end if;

  select c.email into v_email
  from public.clients c
  where c.id = v_inv.client_id and c.deleted_at is null;
  if v_email is null or btrim(v_email) = '' then
    return null;
  end if;

  if exists (
    select 1 from public.payments p
    where p.invoice_id = p_invoice_id and p.deleted_at is null
  ) then
    return null;
  end if;

  select * into v_set from public.reminder_settings where user_id = v_inv.user_id;
  if not found or v_set.enabled is not true then
    return null;
  end if;

  v_freq := coalesce(v_set.frequency_days, 7);
  v_max := coalesce(v_set.max_reminders, 3);
  v_count := coalesce(v_inv.reminder_count, 0);
  if v_freq < 1 or v_max < 1 or v_count >= v_max then
    return null;
  end if;

  select max(d.reserved_on) into v_last
  from public.invoice_reminder_dispatches d
  where d.invoice_id = p_invoice_id and d.status in ('reserved', 'sent');

  if v_last is not null then
    if p_today - v_last < v_freq then
      return null;
    end if;
  elsif p_today - v_inv.due_date < v_freq then
    return null;
  end if;

  insert into public.invoice_reminder_dispatches (invoice_id, user_id, reserved_on, recipient_email)
  values (p_invoice_id, v_inv.user_id, p_today, v_email)
  returning id into v_id;

  update public.invoices set reminder_count = v_count + 1 where id = p_invoice_id;
  return v_id;
exception
  when unique_violation then
    return null;
end;
$$;
