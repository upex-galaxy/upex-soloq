-- SQ-59: automatic reminders for overdue invoices.
-- invoice_reminder_dispatches is the reservation ledger of the daily reminder job. A row is
-- reserved BEFORE the email is sent: the reservation counts toward invoices.reminder_count and
-- toward the frequency, so an interrupted send is never repeated in the same cycle (AC14). A
-- confirmed failure releases the reservation (count restored, row marked failed), and only a
-- confirmed send writes the invoice history event (invoice_events.reminder_sent).
-- Only service_role reaches the table and the three functions. The functions re-check the
-- invoice state under a row lock, so a payment registered, a client deleted or a second
-- concurrent run between the selection and the send never produces a reminder.
-- Revert: drop function public.confirm_invoice_reminder(uuid, text);
--         drop function public.release_invoice_reminder(uuid, text);
--         drop function public.reserve_invoice_reminder(uuid, date);
--         drop table public.invoice_reminder_dispatches;

create table if not exists public.invoice_reminder_dispatches (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  user_id uuid not null,
  reserved_on date not null,
  status text not null default 'reserved' check (status in ('reserved', 'sent', 'failed')),
  recipient_email text not null,
  resend_message_id text,
  error_message text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create unique index if not exists invoice_reminder_dispatches_one_per_day
  on public.invoice_reminder_dispatches (invoice_id, reserved_on)
  where status in ('reserved', 'sent');

create index if not exists invoice_reminder_dispatches_invoice_idx
  on public.invoice_reminder_dispatches (invoice_id, reserved_on desc);

alter table public.invoice_reminder_dispatches enable row level security;

revoke all on public.invoice_reminder_dispatches from public, anon, authenticated;
grant select, insert, update on public.invoice_reminder_dispatches to service_role;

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

create or replace function public.release_invoice_reminder(p_dispatch_id uuid, p_error text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invoice_id uuid;
begin
  select invoice_id into v_invoice_id
  from public.invoice_reminder_dispatches
  where id = p_dispatch_id;
  if not found then
    return false;
  end if;

  perform 1 from public.invoices where id = v_invoice_id for update;

  update public.invoice_reminder_dispatches
  set status = 'failed',
      resolved_at = now(),
      error_message = left(coalesce(p_error, ''), 500)
  where id = p_dispatch_id and status = 'reserved';
  if not found then
    return false;
  end if;

  update public.invoices
  set reminder_count = greatest(coalesce(reminder_count, 0) - 1, 0)
  where id = v_invoice_id;
  return true;
end;
$$;

create or replace function public.confirm_invoice_reminder(p_dispatch_id uuid, p_message_id text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dispatch public.invoice_reminder_dispatches%rowtype;
  v_count integer;
begin
  select * into v_dispatch from public.invoice_reminder_dispatches where id = p_dispatch_id;
  if not found then
    return false;
  end if;

  select coalesce(reminder_count, 0) into v_count
  from public.invoices where id = v_dispatch.invoice_id for update;

  update public.invoice_reminder_dispatches
  set status = 'sent',
      resolved_at = now(),
      resend_message_id = p_message_id
  where id = p_dispatch_id and status = 'reserved';
  if not found then
    return false;
  end if;

  insert into public.invoice_events (invoice_id, event_type, metadata)
  values (
    v_dispatch.invoice_id,
    'reminder_sent',
    jsonb_build_object(
      'sent_at', now(),
      'recipient_email', v_dispatch.recipient_email,
      'reminder_number', v_count,
      'email_message_id', p_message_id,
      'dispatch_id', p_dispatch_id
    )
  );
  return true;
end;
$$;

revoke all on function public.reserve_invoice_reminder(uuid, date) from public, anon, authenticated;
revoke all on function public.release_invoice_reminder(uuid, text) from public, anon, authenticated;
revoke all on function public.confirm_invoice_reminder(uuid, text) from public, anon, authenticated;
grant execute on function public.reserve_invoice_reminder(uuid, date) to service_role;
grant execute on function public.release_invoice_reminder(uuid, text) to service_role;
grant execute on function public.confirm_invoice_reminder(uuid, text) to service_role;
