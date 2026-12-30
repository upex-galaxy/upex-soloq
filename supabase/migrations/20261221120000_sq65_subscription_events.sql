-- SQ-65: idempotent Stripe webhook processing for the Pro upgrade.
-- subscription_events stores every processed Stripe event id (unique) and is
-- written in the same transaction as the subscription update, so a failed
-- write never leaves a processed mark behind. Stale events are rejected by
-- comparing the event `created` timestamp with the events already applied.

create table if not exists public.subscription_events (
  id uuid primary key default gen_random_uuid(),
  event_id text not null,
  event_type text not null,
  event_created timestamptz not null,
  user_id uuid not null,
  outcome text not null,
  processed_at timestamptz not null default now(),
  constraint subscription_events_event_id_key unique (event_id)
);

create index if not exists subscription_events_user_created_idx
  on public.subscription_events (user_id, event_created desc);

alter table public.subscription_events enable row level security;

revoke all on table public.subscription_events from anon, authenticated;

create or replace function public.apply_checkout_completed(
  p_event_id text,
  p_event_type text,
  p_event_created timestamptz,
  p_user_id uuid,
  p_customer_id text,
  p_subscription_id text,
  p_period_start timestamptz,
  p_period_end timestamptz
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sub public.subscription%rowtype;
  v_outcome text;
begin
  select * into v_sub from public.subscription where user_id = p_user_id for update;
  if not found then
    return 'no_user';
  end if;

  insert into public.subscription_events (event_id, event_type, event_created, user_id, outcome)
  values (p_event_id, p_event_type, p_event_created, p_user_id, 'pending')
  on conflict (event_id) do nothing;
  if not found then
    return 'duplicate';
  end if;

  if exists (
    select 1 from public.subscription_events
    where user_id = p_user_id
      and event_id <> p_event_id
      and event_created > p_event_created
  ) then
    v_outcome := 'stale';
  elsif v_sub.status in ('canceled', 'past_due')
    and v_sub.updated_at is not null
    and v_sub.updated_at > p_event_created then
    v_outcome := 'stale';
  elsif v_sub.plan = 'pro' and v_sub.status = 'active' then
    if v_sub.stripe_subscription_id is distinct from p_subscription_id then
      v_outcome := 'already_pro';
    else
      v_outcome := 'noop';
    end if;
  else
    update public.subscription
    set plan = 'pro',
        status = 'active',
        stripe_customer_id = p_customer_id,
        stripe_subscription_id = p_subscription_id,
        current_period_start = p_period_start,
        current_period_end = p_period_end,
        cancel_at_period_end = false,
        updated_at = now()
    where user_id = p_user_id;
    v_outcome := 'applied';
  end if;

  update public.subscription_events set outcome = v_outcome where event_id = p_event_id;
  return v_outcome;
end;
$$;

revoke all on function public.apply_checkout_completed(text, text, timestamptz, uuid, text, text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.apply_checkout_completed(text, text, timestamptz, uuid, text, text, timestamptz, timestamptz) to service_role;
