-- SQ-66: keep public.subscription in sync with Stripe after the Pro upgrade.
-- apply_subscription_update applies the subscription state that the webhook
-- handler re-reads from Stripe on customer.subscription.updated,
-- customer.subscription.deleted, invoice.payment_failed and invoice.paid. The
-- row is matched by the stored subscription and customer ids. subscription_events
-- (SQ-65) only guards against a repeated event id: delivery order is not
-- guaranteed, so events are not rejected by their created time. A canceled row
-- never revives. past_due_since keeps the first failed charge of the unpaid
-- invoice (the earliest event wins) and is cleared when the subscription is active
-- again. cancel_at keeps the scheduled end when Stripe sets it instead of
-- cancel_at_period_end.

alter table public.subscription
  add column if not exists past_due_since timestamptz,
  add column if not exists cancel_at timestamptz;

create or replace function public.apply_subscription_update(
  p_event_id text,
  p_event_type text,
  p_event_created timestamptz,
  p_subscription_id text,
  p_customer_id text,
  p_status text,
  p_cancel_at_period_end boolean,
  p_cancel_at timestamptz,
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
  if p_status not in ('active', 'past_due', 'canceled', 'incomplete') then
    return 'ignored';
  end if;

  select * into v_sub
  from public.subscription
  where stripe_subscription_id = p_subscription_id
    and stripe_customer_id = p_customer_id
  for update;
  if not found then
    return 'unknown_subscription';
  end if;

  insert into public.subscription_events (event_id, event_type, event_created, user_id, outcome)
  values (p_event_id, p_event_type, p_event_created, v_sub.user_id, 'pending')
  on conflict (event_id) do nothing;
  if not found then
    return 'duplicate';
  end if;

  if v_sub.status = 'canceled' and p_status <> 'canceled' then
    v_outcome := 'ignored';
  else
    update public.subscription
    set status = p_status::public.subscription_status,
        cancel_at_period_end = p_cancel_at_period_end,
        cancel_at = p_cancel_at,
        current_period_start = coalesce(p_period_start, current_period_start),
        current_period_end = coalesce(p_period_end, current_period_end),
        past_due_since = case
          when p_status = 'past_due' then least(coalesce(past_due_since, p_event_created), p_event_created)
          when p_status = 'active' then null
          else past_due_since
        end,
        updated_at = case
          when status is distinct from p_status::public.subscription_status then now()
          else updated_at
        end
    where user_id = v_sub.user_id;
    v_outcome := 'applied';
  end if;

  update public.subscription_events set outcome = v_outcome where event_id = p_event_id;
  return v_outcome;
end;
$$;

revoke all on function public.apply_subscription_update(text, text, timestamptz, text, text, text, boolean, timestamptz, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.apply_subscription_update(text, text, timestamptz, text, text, text, boolean, timestamptz, timestamptz, timestamptz) to service_role;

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

  if v_sub.status in ('canceled', 'past_due')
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
        cancel_at = null,
        past_due_since = null,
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
