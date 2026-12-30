import { describe, expect, it } from 'bun:test';
import { getCheckoutBlock, getSubscriptionView, hasProAccess, type SubscriptionAccess } from './subscription';

const NOW = new Date('2026-12-22T12:00:00.000Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
const daysAhead = (days: number) => new Date(NOW.getTime() + days * 24 * 60 * 60 * 1000).toISOString();

const sub = (overrides: Partial<SubscriptionAccess> = {}): SubscriptionAccess => ({
  plan: 'pro',
  status: 'active',
  updated_at: null,
  current_period_end: daysAhead(10),
  cancel_at_period_end: false,
  cancel_at: null,
  past_due_since: null,
  ...overrides,
});

describe('hasProAccess', () => {
  it('is false without a subscription', () => {
    expect(hasProAccess(null, NOW)).toBe(false);
    expect(hasProAccess(undefined, NOW)).toBe(false);
  });

  it('is false on the free plan whatever the status', () => {
    expect(hasProAccess(sub({ plan: 'free' }), NOW)).toBe(false);
  });

  it('is true for pro active', () => {
    expect(hasProAccess(sub(), NOW)).toBe(true);
  });

  it('is false for pro incomplete and for pro canceled', () => {
    expect(hasProAccess(sub({ status: 'incomplete' }), NOW)).toBe(false);
    expect(hasProAccess(sub({ status: 'canceled' }), NOW)).toBe(false);
  });

  it('keeps Pro while now is before the period end of a pending cancellation, then drops it at the exact instant', () => {
    const end = '2027-02-10T12:00:00.000Z';
    const pending = sub({ cancel_at_period_end: true, current_period_end: end });
    expect(hasProAccess(pending, new Date('2027-02-10T11:59:59.999Z'))).toBe(true);
    expect(hasProAccess(pending, new Date(end))).toBe(false);
    expect(hasProAccess(pending, new Date('2027-03-01T00:00:00.000Z'))).toBe(false);
  });

  it('uses cancel_at over the period end when it is set', () => {
    const pending = sub({ cancel_at: daysAhead(3), current_period_end: daysAhead(20) });
    expect(hasProAccess(pending, NOW)).toBe(true);
    expect(hasProAccess(pending, new Date(daysAhead(3)))).toBe(false);
  });

  it('fails closed on a pending cancellation without a known end', () => {
    expect(hasProAccess(sub({ cancel_at_period_end: true, current_period_end: null }), NOW)).toBe(false);
  });

  it('keeps Pro in past_due just inside 7 days of the first failed charge', () => {
    expect(hasProAccess(sub({ status: 'past_due', past_due_since: daysAgo(2) }), NOW)).toBe(true);
    expect(hasProAccess(sub({ status: 'past_due', past_due_since: daysAgo(6.99) }), NOW)).toBe(true);
  });

  it('loses Pro in past_due at exactly 7 days and after, however long retries continue', () => {
    expect(hasProAccess(sub({ status: 'past_due', past_due_since: daysAgo(7) }), NOW)).toBe(false);
    expect(hasProAccess(sub({ status: 'past_due', past_due_since: daysAgo(10) }), NOW)).toBe(false);
  });

  it('counts the grace from past_due_since, not from later updates of the row', () => {
    expect(
      hasProAccess(sub({ status: 'past_due', past_due_since: daysAgo(8), updated_at: daysAgo(1) }), NOW)
    ).toBe(false);
  });

  it('falls back to updated_at when the grace start was never recorded, and locks when both are missing or invalid', () => {
    expect(hasProAccess(sub({ status: 'past_due', updated_at: daysAgo(2) }), NOW)).toBe(true);
    expect(hasProAccess(sub({ status: 'past_due' }), NOW)).toBe(false);
    expect(hasProAccess(sub({ status: 'past_due', past_due_since: 'nope', updated_at: 'nope' }), NOW)).toBe(false);
  });
});

describe('getSubscriptionView', () => {
  it('is free without a subscription or on the free plan: upgrade offered, no billing management', () => {
    expect(getSubscriptionView(null, NOW)).toMatchObject({
      kind: 'free',
      hasAccess: false,
      canManageBilling: false,
      canReactivate: false,
      canUpgrade: true,
    });
    expect(getSubscriptionView(sub({ plan: 'free' }), NOW)).toMatchObject({ kind: 'free', canManageBilling: false });
  });

  it('shows the next billing date for an active Pro subscription, with no upgrade', () => {
    expect(getSubscriptionView(sub(), NOW)).toMatchObject({
      kind: 'active',
      hasAccess: true,
      nextBillingAt: daysAhead(10),
      endsAt: null,
      canReactivate: false,
      canManageBilling: true,
      canUpgrade: false,
    });
  });

  it('shows the end date, no billing date and reactivation when cancel is scheduled', () => {
    expect(getSubscriptionView(sub({ cancel_at_period_end: true }), NOW)).toMatchObject({
      kind: 'ending',
      hasAccess: true,
      endsAt: daysAhead(10),
      nextBillingAt: null,
      canReactivate: true,
      canManageBilling: true,
      canUpgrade: false,
    });
  });

  it('shows cancel_at as the end date when it is set', () => {
    expect(getSubscriptionView(sub({ cancel_at: daysAhead(4) }), NOW)).toMatchObject({
      kind: 'ending',
      endsAt: daysAhead(4),
    });
  });

  it('is free once the cancelled period is over, even if the deletion event never arrived', () => {
    expect(getSubscriptionView(sub({ cancel_at_period_end: true, current_period_end: daysAgo(0) }), NOW)).toMatchObject({
      kind: 'free',
      hasAccess: false,
      canReactivate: false,
      canManageBilling: false,
      canUpgrade: true,
    });
  });

  it('is free for a canceled subscription: no Reactivate, no Manage Billing', () => {
    expect(getSubscriptionView(sub({ status: 'canceled' }), NOW)).toMatchObject({
      kind: 'free',
      canReactivate: false,
      canManageBilling: false,
      canUpgrade: true,
    });
  });

  it('flags past_due inside the grace with the grace end date and no upgrade', () => {
    const result = getSubscriptionView(sub({ status: 'past_due', past_due_since: daysAgo(2) }), NOW);
    expect(result).toMatchObject({
      kind: 'past_due_grace',
      hasAccess: true,
      canManageBilling: true,
      canUpgrade: false,
    });
    expect(result.graceEndsAt).toBe(daysAhead(5));
  });

  it('is Pro without access after the grace: portal link, no upgrade', () => {
    expect(getSubscriptionView(sub({ status: 'past_due', past_due_since: daysAgo(7) }), NOW)).toMatchObject({
      kind: 'past_due_expired',
      hasAccess: false,
      canManageBilling: true,
      canUpgrade: false,
    });
  });

  it('is free for an incomplete Pro row', () => {
    expect(getSubscriptionView(sub({ status: 'incomplete' }), NOW)).toMatchObject({ kind: 'free', hasAccess: false });
  });
});

describe('getCheckoutBlock', () => {
  it('does not block a Free user, a canceled subscription or an ended cancellation', () => {
    expect(getCheckoutBlock(null, NOW)).toBeNull();
    expect(getCheckoutBlock(sub({ plan: 'free' }), NOW)).toBeNull();
    expect(getCheckoutBlock(sub({ status: 'canceled' }), NOW)).toBeNull();
    expect(getCheckoutBlock(sub({ cancel_at_period_end: true, current_period_end: daysAgo(1) }), NOW)).toBeNull();
  });

  it('blocks active, pending cancellation with its end date, and past_due before and after the grace', () => {
    expect(getCheckoutBlock(sub(), NOW)).toEqual({ reason: 'active' });
    expect(getCheckoutBlock(sub({ cancel_at_period_end: true }), NOW)).toEqual({
      reason: 'ending',
      endsAt: daysAhead(10),
    });
    expect(getCheckoutBlock(sub({ status: 'past_due', past_due_since: daysAgo(1) }), NOW)).toEqual({
      reason: 'past_due',
    });
    expect(getCheckoutBlock(sub({ status: 'past_due', past_due_since: daysAgo(9) }), NOW)).toEqual({
      reason: 'past_due',
    });
  });
});
