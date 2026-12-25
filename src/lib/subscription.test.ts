import { describe, expect, it } from 'bun:test';
import { getSubscriptionView, hasProAccess } from './subscription';

const NOW = new Date('2026-12-22T12:00:00.000Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
const daysAhead = (days: number) => new Date(NOW.getTime() + days * 24 * 60 * 60 * 1000).toISOString();

type Input = Parameters<typeof hasProAccess>[0];
const sub = (overrides: Partial<NonNullable<Input>>): Input => ({
  plan: 'pro',
  status: 'active',
  updated_at: null,
  current_period_end: null,
  ...overrides,
});

describe('hasProAccess', () => {
  it('is false without a subscription', () => {
    expect(hasProAccess(null, NOW)).toBe(false);
    expect(hasProAccess(undefined, NOW)).toBe(false);
  });

  it('is false on the free plan whatever the status', () => {
    expect(hasProAccess(sub({ plan: 'free', status: 'active' }), NOW)).toBe(false);
  });

  it('is true for pro active, also with cancel scheduled at period end', () => {
    expect(hasProAccess(sub({ status: 'active' }), NOW)).toBe(true);
  });

  it('is false for pro incomplete', () => {
    expect(hasProAccess(sub({ status: 'incomplete', updated_at: daysAgo(0) }), NOW)).toBe(false);
  });

  it('keeps Pro in past_due 2 days into the grace', () => {
    expect(hasProAccess(sub({ status: 'past_due', updated_at: daysAgo(2) }), NOW)).toBe(true);
  });

  it('keeps Pro in past_due just inside 7 days', () => {
    expect(hasProAccess(sub({ status: 'past_due', updated_at: daysAgo(6.99) }), NOW)).toBe(true);
  });

  it('loses Pro in past_due at and beyond 7 days', () => {
    expect(hasProAccess(sub({ status: 'past_due', updated_at: daysAgo(7) }), NOW)).toBe(false);
    expect(hasProAccess(sub({ status: 'past_due', updated_at: daysAgo(10) }), NOW)).toBe(false);
  });

  it('loses Pro in past_due when the grace start is unknown or invalid', () => {
    expect(hasProAccess(sub({ status: 'past_due', updated_at: null }), NOW)).toBe(false);
    expect(hasProAccess(sub({ status: 'past_due', updated_at: 'nope' }), NOW)).toBe(false);
  });

  it('keeps Pro in canceled until the period ends, then loses it', () => {
    expect(hasProAccess(sub({ status: 'canceled', current_period_end: daysAhead(3) }), NOW)).toBe(true);
    expect(hasProAccess(sub({ status: 'canceled', current_period_end: daysAgo(1) }), NOW)).toBe(false);
    expect(hasProAccess(sub({ status: 'canceled', current_period_end: null }), NOW)).toBe(false);
  });
});

type ViewInput = NonNullable<Parameters<typeof getSubscriptionView>[0]>;
const view = (overrides: Partial<ViewInput>) =>
  getSubscriptionView(
    {
      plan: 'pro',
      status: 'active',
      updated_at: null,
      current_period_end: daysAhead(10),
      cancel_at_period_end: false,
      ...overrides,
    },
    NOW
  );

describe('getSubscriptionView', () => {
  it('is free without a subscription or on the free plan, with no billing management', () => {
    expect(getSubscriptionView(null, NOW)).toMatchObject({ kind: 'free', hasAccess: false, canManageBilling: false });
    expect(view({ plan: 'free' })).toMatchObject({ kind: 'free', canManageBilling: false });
  });

  it('shows the next billing date for an active Pro subscription', () => {
    expect(view({})).toMatchObject({
      kind: 'active',
      hasAccess: true,
      nextBillingAt: daysAhead(10),
      canReactivate: false,
      canManageBilling: true,
    });
  });

  it('shows the end date and offers reactivation when cancel is scheduled at period end', () => {
    expect(view({ cancel_at_period_end: true })).toMatchObject({
      kind: 'ending',
      hasAccess: true,
      endsAt: daysAhead(10),
      canReactivate: true,
    });
  });

  it('keeps access but offers no reactivation for a canceled subscription still inside its period', () => {
    expect(view({ status: 'canceled' })).toMatchObject({
      kind: 'ending',
      hasAccess: true,
      endsAt: daysAhead(10),
      canReactivate: false,
    });
  });

  it('is ended once the canceled period is over', () => {
    expect(view({ status: 'canceled', current_period_end: daysAgo(1) })).toMatchObject({
      kind: 'ended',
      hasAccess: false,
      endsAt: null,
    });
  });

  it('flags past_due inside the grace with the grace end date', () => {
    const result = view({ status: 'past_due', updated_at: daysAgo(2) });
    expect(result).toMatchObject({ kind: 'past_due_grace', hasAccess: true, canManageBilling: true });
    expect(result.graceEndsAt).toBe(daysAhead(5));
  });

  it('flags past_due after the grace as expired without access, but still manageable', () => {
    expect(view({ status: 'past_due', updated_at: daysAgo(7) })).toMatchObject({
      kind: 'past_due_expired',
      hasAccess: false,
      canManageBilling: true,
    });
  });

  it('is free for an incomplete Pro row', () => {
    expect(view({ status: 'incomplete' })).toMatchObject({ kind: 'free', hasAccess: false });
  });
});
