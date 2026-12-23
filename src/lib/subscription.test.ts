import { describe, expect, it } from 'bun:test';
import { hasProAccess } from './subscription';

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
