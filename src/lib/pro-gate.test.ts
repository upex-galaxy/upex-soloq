import { describe, expect, it } from 'bun:test';
import {
  getDisplayedReminderValues,
  getProGate,
  isLockedSelectKey,
  overdueNoticeText,
  resolvePlanState,
  type PlanState,
} from './pro-gate';
import type { SubscriptionAccess } from './subscription';

const NOW = new Date('2026-12-29T12:00:00.000Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();
const daysAhead = (days: number) => new Date(NOW.getTime() + days * 86_400_000).toISOString();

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

const state = (subscription: SubscriptionAccess | null | undefined, isError = false) =>
  resolvePlanState({ subscription, isError, now: NOW });

describe('resolvePlanState', () => {
  it('is loading until the plan arrives and unknown when the read failed without data', () => {
    expect(state(undefined)).toBe('loading');
    expect(state(undefined, true)).toBe('unknown');
  });

  it('keeps the last known plan when a refetch fails', () => {
    expect(state(sub(), true)).toBe('pro');
  });

  it('is free without a subscription row and on the free plan', () => {
    expect(state(null)).toBe('free');
    expect(state(sub({ plan: 'free' }))).toBe('free');
  });

  it('is pro for active, cancel pending before the end and past due inside the grace', () => {
    expect(state(sub())).toBe('pro');
    expect(state(sub({ cancel_at_period_end: true, current_period_end: daysAhead(3) }))).toBe('pro');
    expect(state(sub({ status: 'past_due', past_due_since: daysAgo(6.9) }))).toBe('pro');
  });

  it('is payment_pending exactly at 7 days after the first failed charge', () => {
    expect(state(sub({ status: 'past_due', past_due_since: daysAgo(7) }))).toBe('payment_pending');
    expect(state(sub({ status: 'past_due', past_due_since: daysAgo(30) }))).toBe('payment_pending');
  });

  it('is free again once the paid period of a cancelled subscription ended', () => {
    expect(state(sub({ cancel_at_period_end: true, current_period_end: daysAgo(1) }))).toBe('free');
    expect(state(sub({ status: 'canceled' }))).toBe('free');
  });
});

describe('getProGate', () => {
  const gate = (s: PlanState) => getProGate(s);

  it('free: locked with badge, tooltip, banner, upgrade and prompt on select', () => {
    expect(gate('free')).toEqual({
      locked: true,
      showBadge: true,
      showTooltip: true,
      showLockedBanner: true,
      offersUpgrade: true,
      showPlanUnknown: false,
      selectAction: 'upgrade_prompt',
      sidebarOpens: 'upgrade_prompt',
    });
  });

  it('pro: unlocked and without any Pro signal', () => {
    expect(gate('pro')).toEqual({
      locked: false,
      showBadge: false,
      showTooltip: false,
      showLockedBanner: false,
      offersUpgrade: false,
      showPlanUnknown: false,
      selectAction: 'none',
      sidebarOpens: 'settings',
    });
  });

  it('payment pending: locked, payment message on select, no badge, tooltip or offer', () => {
    const g = gate('payment_pending');
    expect(g.locked).toBe(true);
    expect(g.selectAction).toBe('payment_pending');
    expect(g.sidebarOpens).toBe('settings');
    expect(g.showBadge || g.showTooltip || g.offersUpgrade || g.showLockedBanner).toBe(false);
  });

  it('unknown: locked with the retry message and no offer', () => {
    const g = gate('unknown');
    expect(g.locked).toBe(true);
    expect(g.showPlanUnknown).toBe(true);
    expect(g.selectAction).toBe('none');
    expect(g.sidebarOpens).toBe('settings');
    expect(g.showBadge || g.showTooltip || g.offersUpgrade || g.showLockedBanner).toBe(false);
  });

  it('loading: locked and silent', () => {
    const g = gate('loading');
    expect(g.locked).toBe(true);
    expect(g.showPlanUnknown || g.showBadge || g.offersUpgrade || g.showLockedBanner).toBe(false);
    expect(g.selectAction).toBe('none');
  });
});

describe('overdueNoticeText', () => {
  it('uses the singular for one invoice and the plural otherwise', () => {
    expect(overdueNoticeText(1)).toBe(
      'Tienes 1 factura vencida. Mejora a Pro para recordatorios automáticos'
    );
    expect(overdueNoticeText(3)).toBe(
      'Tienes 3 facturas vencidas. Mejora a Pro para recordatorios automáticos'
    );
  });
});

describe('getDisplayedReminderValues', () => {
  const stored = { enabled: true, frequency_days: 5, max_reminders: 4 };

  it('shows off, 7 and 3 whenever the plan is not pro, whatever is stored', () => {
    for (const s of ['free', 'payment_pending', 'unknown', 'loading'] as const) {
      expect(getDisplayedReminderValues(s, stored)).toEqual({
        enabled: false,
        frequencyDays: 7,
        maxReminders: 3,
      });
    }
  });

  it('restores the stored values when pro returns', () => {
    expect(getDisplayedReminderValues('pro', stored)).toEqual({
      enabled: true,
      frequencyDays: 5,
      maxReminders: 4,
    });
  });

  it('falls back to the defaults for a pro user without a row or with null columns', () => {
    const defaults = { enabled: false, frequencyDays: 7, maxReminders: 3 };
    expect(getDisplayedReminderValues('pro', null)).toEqual(defaults);
    expect(
      getDisplayedReminderValues('pro', { enabled: null, frequency_days: null, max_reminders: null })
    ).toEqual(defaults);
  });
});

describe('isLockedSelectKey', () => {
  it.each(['Enter', ' ', '5', 'a', 'ArrowUp', 'ArrowDown', 'Backspace', 'Delete'])('selects on %p', key => {
    expect(isLockedSelectKey({ key })).toBe(true);
  });

  it.each(['Tab', 'Escape', 'Shift', 'Control', 'Alt', 'Meta', 'F5', 'F12'])('does not select on %p', key => {
    expect(isLockedSelectKey({ key })).toBe(false);
  });

  it('keeps Shift+Tab and browser shortcuts out', () => {
    expect(isLockedSelectKey({ key: 'Tab', ctrlKey: false })).toBe(false);
    expect(isLockedSelectKey({ key: 'c', ctrlKey: true })).toBe(false);
    expect(isLockedSelectKey({ key: 'r', metaKey: true })).toBe(false);
  });
});