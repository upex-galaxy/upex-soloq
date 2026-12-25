-- SQ-66: keep public.subscription in sync with Stripe after the Pro upgrade.
-- apply_subscription_update handles customer.subscription.updated and
-- customer.subscription.deleted. It reuses subscription_events (SQ-65) for
-- idempotency and ordering: the event id is unique, and an event older than one
-- already recorded for the same user is stale. updated_at only moves when the
-- status changes, because the past_due grace period is counted from it.

create or replace function public.apply_subscription_update(
  p_event_id text,
  p_event_type text,
  p_event_created timestamptz,
  p_subscription_id text,
  p_customer_id text,
  p_status text,
  p_cancel_at_period_end boolean,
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
  if p_status not in ('active', 'past_due', 'canceled') then
    return 'ignored';
  end if;

  select * into v_sub
  from public.subscription
  where stripe_subscription_id = p_subscription_id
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

  if exists (
    select 1 from public.subscription_events
    where user_id = v_sub.user_id
      and event_id <> p_event_id
      and event_created > p_event_created
  ) then
    v_outcome := 'stale';
  else
    update public.subscription
    set status = p_status::public.subscription_status,
        cancel_at_period_end = p_cancel_at_period_end,
        stripe_customer_id = coalesce(p_customer_id, stripe_customer_id),
        current_period_start = coalesce(p_period_start, current_period_start),
        current_period_end = coalesce(p_period_end, current_period_end),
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

revoke all on function public.apply_subscription_update(text, text, timestamptz, text, text, text, boolean, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.apply_subscription_update(text, text, timestamptz, text, text, text, boolean, timestamptz, timestamptz) to service_role;
