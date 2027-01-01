import { describe, expect, it } from 'bun:test';
import type { SubscriptionAccess } from '@/lib/subscription';
import { evaluateReminder, type ReminderDecisionInput } from './eligibility';

const NOW = new Date('2027-01-22T14:00:00Z');

function pro(overrides: Partial<SubscriptionAccess> = {}): SubscriptionAccess {
  return {
    plan: 'pro',
    status: 'active',
    updated_at: '2026-12-01T00:00:00Z',
    current_period_end: '2027-02-01T00:00:00Z',
    cancel_at_period_end: false,
    cancel_at: null,
    past_due_since: null,
    ...overrides,
  };
}

function input(overrides: Partial<ReminderDecisionInput> = {}): ReminderDecisionInput {
  return {
    today: '2027-01-22',
    now: NOW,
    subscription: pro(),
    settings: { enabled: true, frequencyDays: 7, maxReminders: 3 },
    invoice: {
      status: 'sent',
      dueDate: '2027-01-15',
      deletedAt: null,
      reminderCount: 0,
      hasActivePayment: false,
      paused: false,
      clientActive: true,
    },
    lastReminderOn: null,
    ...overrides,
  };
}

function withInvoice(patch: Partial<ReminderDecisionInput['invoice']>, rest: Partial<ReminderDecisionInput> = {}) {
  return input({ ...rest, invoice: { ...input().invoice, ...patch } });
}

describe('first reminder (AC1, B1 to B4)', () => {
  it('waits until the frequency has passed since the due date', () => {
    expect(evaluateReminder(input({ today: '2027-01-21' }))).toEqual({ eligible: false, reason: 'too_soon' });
    expect(evaluateReminder(input({ today: '2027-01-22' }))).toEqual({ eligible: true });
  });

  it('does not send on the due date and sends the day after with frequency 1', () => {
    const daily = { enabled: true, frequencyDays: 1, maxReminders: 3 };
    expect(evaluateReminder(input({ today: '2027-01-15', settings: daily }))).toEqual({
      eligible: false,
      reason: 'not_overdue',
    });
    expect(evaluateReminder(input({ today: '2027-01-16', settings: daily }))).toEqual({ eligible: true });
  });

  it('sends once when a check was missed', () => {
    expect(evaluateReminder(input({ today: '2027-01-23' }))).toEqual({ eligible: true });
  });

  it('sends a single reminder for an invoice already long overdue (AC4)', () => {
    const decision = withInvoice({ dueDate: '2026-12-13' });
    expect(evaluateReminder(decision)).toEqual({ eligible: true });
    expect(evaluateReminder({ ...decision, lastReminderOn: '2027-01-22', today: '2027-01-28' })).toEqual({
      eligible: false,
      reason: 'too_soon',
    });
  });

  it('respects a 30 day frequency at days 29 and 30 (B6)', () => {
    const monthly = { enabled: true, frequencyDays: 30, maxReminders: 3 };
    expect(evaluateReminder(input({ today: '2027-02-13', settings: monthly })).eligible).toBe(false);
    expect(evaluateReminder(input({ today: '2027-02-14', settings: monthly })).eligible).toBe(true);
  });
});

describe('following reminders (AC2, AC5)', () => {
  it('waits the full frequency since the last reminder', () => {
    const base = withInvoice({ reminderCount: 1 }, { lastReminderOn: '2027-02-20' });
    expect(evaluateReminder({ ...base, today: '2027-02-26' })).toEqual({ eligible: false, reason: 'too_soon' });
    expect(evaluateReminder({ ...base, today: '2027-02-27' })).toEqual({ eligible: true });
  });

  it('sends nothing twice on the same day', () => {
    const base = withInvoice({ reminderCount: 1 }, { lastReminderOn: '2027-01-22' });
    expect(evaluateReminder(base)).toEqual({ eligible: false, reason: 'too_soon' });
  });

  it('counts an interrupted reservation like a sent reminder (AC14)', () => {
    const base = withInvoice({ reminderCount: 1 }, { lastReminderOn: '2027-01-22', today: '2027-01-23' });
    expect(evaluateReminder(base).eligible).toBe(false);
  });
});

describe('maximum (AC3, AC15, AC16, B7 to B10)', () => {
  it('sends the last allowed reminder and then stops', () => {
    expect(evaluateReminder(withInvoice({ reminderCount: 2 })).eligible).toBe(true);
    expect(evaluateReminder(withInvoice({ reminderCount: 3 }))).toEqual({ eligible: false, reason: 'max_reached' });
  });

  it('sends exactly one reminder when the maximum is 1', () => {
    const one = { enabled: true, frequencyDays: 7, maxReminders: 1 };
    expect(evaluateReminder(input({ settings: one })).eligible).toBe(true);
    expect(evaluateReminder(withInvoice({ reminderCount: 1 }, { settings: one })).eligible).toBe(false);
  });

  it('sends nothing when the maximum was lowered below the count', () => {
    const lowered = { enabled: true, frequencyDays: 7, maxReminders: 2 };
    expect(evaluateReminder(withInvoice({ reminderCount: 3 }, { settings: lowered }))).toEqual({
      eligible: false,
      reason: 'max_reached',
    });
  });

  it('continues the count after a reverted payment', () => {
    const reverted = withInvoice({ status: 'overdue', reminderCount: 2 }, { lastReminderOn: '2027-01-10' });
    expect(evaluateReminder(reverted)).toEqual({ eligible: true });
  });
});

describe('invoice state (AC6, AC13, AC17)', () => {
  it('skips invoices that are not awaiting an overdue payment', () => {
    expect(evaluateReminder(withInvoice({ status: 'paid' }))).toEqual({ eligible: false, reason: 'invoice_status' });
    expect(evaluateReminder(withInvoice({ status: 'draft' }))).toEqual({ eligible: false, reason: 'invoice_status' });
    expect(evaluateReminder(withInvoice({ status: 'cancelled' }))).toEqual({
      eligible: false,
      reason: 'invoice_status',
    });
    expect(evaluateReminder(withInvoice({ deletedAt: '2027-01-20T00:00:00Z' }))).toEqual({
      eligible: false,
      reason: 'invoice_status',
    });
  });

  it('skips an invoice that still reads as sent but has a payment', () => {
    expect(evaluateReminder(withInvoice({ hasActivePayment: true }))).toEqual({ eligible: false, reason: 'paid' });
  });

  it('skips an invoice sent and due today', () => {
    expect(evaluateReminder(withInvoice({ dueDate: '2027-01-22' }))).toEqual({
      eligible: false,
      reason: 'not_overdue',
    });
  });

  it('skips an invoice whose client was deleted', () => {
    expect(evaluateReminder(withInvoice({ clientActive: false }))).toEqual({
      eligible: false,
      reason: 'client_unavailable',
    });
  });
});

describe('plan and settings decision table (D1 to D8, AC7 to AC9)', () => {
  const enabled = { enabled: true, frequencyDays: 7, maxReminders: 3 };

  it('D1 Pro active with reminders enabled sends', () => {
    expect(evaluateReminder(input({ subscription: pro(), settings: enabled })).eligible).toBe(true);
  });

  it('D2 Pro active with reminders disabled does not send', () => {
    expect(evaluateReminder(input({ settings: { ...enabled, enabled: false } }))).toEqual({
      eligible: false,
      reason: 'disabled',
    });
  });

  it('D3 Pro active never set up does not send', () => {
    expect(evaluateReminder(input({ settings: null }))).toEqual({ eligible: false, reason: 'disabled' });
    expect(
      evaluateReminder(input({ settings: { enabled: null, frequencyDays: null, maxReminders: null } }))
    ).toEqual({ eligible: false, reason: 'disabled' });
  });

  it('D4 Free does not send', () => {
    expect(evaluateReminder(input({ subscription: { ...pro(), plan: 'free' } }))).toEqual({
      eligible: false,
      reason: 'pro_required',
    });
    expect(evaluateReminder(input({ subscription: null }))).toEqual({ eligible: false, reason: 'pro_required' });
  });

  it('D5 and D6 cancelled Pro sends until the paid period ends', () => {
    const cancelled = pro({ cancel_at_period_end: true, current_period_end: '2027-02-10T00:00:00Z' });
    expect(evaluateReminder(input({ subscription: cancelled, now: new Date('2027-02-09T23:59:00Z') })).eligible).toBe(
      true
    );
    expect(evaluateReminder(input({ subscription: cancelled, now: new Date('2027-02-10T00:00:00Z') }))).toEqual({
      eligible: false,
      reason: 'pro_required',
    });
  });

  it('D7 and D8 a failed charge keeps Pro for 7 days from the first failure', () => {
    const pastDue = pro({ status: 'past_due', past_due_since: '2027-01-15T10:00:00Z', updated_at: '2027-01-21T10:00:00Z' });
    expect(evaluateReminder(input({ subscription: pastDue, now: new Date('2027-01-22T09:59:00Z') })).eligible).toBe(
      true
    );
    expect(evaluateReminder(input({ subscription: pastDue, now: new Date('2027-01-22T10:00:00Z') }))).toEqual({
      eligible: false,
      reason: 'pro_required',
    });
  });

  it('a canceled subscription does not send', () => {
    expect(evaluateReminder(input({ subscription: pro({ status: 'canceled' }) })).eligible).toBe(false);
  });
});

describe('settings validity', () => {
  it('uses the defaults for missing values', () => {
    const settings = { enabled: true, frequencyDays: null, maxReminders: null };
    expect(evaluateReminder(input({ settings })).eligible).toBe(true);
    expect(evaluateReminder(withInvoice({ reminderCount: 3 }, { settings })).eligible).toBe(false);
  });

  it('fails closed on a stored value that cannot be honored', () => {
    for (const settings of [
      { enabled: true, frequencyDays: 0, maxReminders: 3 },
      { enabled: true, frequencyDays: 7, maxReminders: 0 },
      { enabled: true, frequencyDays: 1.5, maxReminders: 3 },
    ]) {
      expect(evaluateReminder(input({ settings }))).toEqual({ eligible: false, reason: 'invalid_settings' });
    }
  });
});

describe('paused invoice (SQ-62 AC3, AC8, AC10, AC16, AC19)', () => {
  it('skips a paused invoice even when it is otherwise due', () => {
    expect(evaluateReminder(withInvoice({ paused: true }))).toEqual({ eligible: false, reason: 'paused' });
  });

  it('skips a paused invoice that has reached the maximum, and stays paused if the maximum is raised', () => {
    const atMax = withInvoice({ paused: true, reminderCount: 3 });
    expect(evaluateReminder(atMax)).toEqual({ eligible: false, reason: 'paused' });
    const raised = withInvoice(
      { paused: true, reminderCount: 3 },
      { settings: { enabled: true, frequencyDays: 7, maxReminders: 4 } }
    );
    expect(evaluateReminder(raised)).toEqual({ eligible: false, reason: 'paused' });
  });

  it('keeps skipping after Pro returns and reminders are turned on again', () => {
    expect(evaluateReminder(withInvoice({ paused: true }, { subscription: pro(), settings: { enabled: true, frequencyDays: 7, maxReminders: 3 } }))).toEqual({
      eligible: false,
      reason: 'paused',
    });
  });

  it('sends again once resumed, counting the reminders sent before the pause', () => {
    expect(evaluateReminder(withInvoice({ paused: false, reminderCount: 1 }, { lastReminderOn: '2027-01-01' }))).toEqual({
      eligible: true,
    });
    expect(evaluateReminder(withInvoice({ paused: false, reminderCount: 3 }, { lastReminderOn: '2027-01-01' }))).toEqual({
      eligible: false,
      reason: 'max_reached',
    });
  });

  it('still reports the plan reason first when Pro ended', () => {
    expect(
      evaluateReminder(withInvoice({ paused: true }, { subscription: pro({ status: 'canceled' }) }))
    ).toEqual({ eligible: false, reason: 'pro_required' });
  });
});
