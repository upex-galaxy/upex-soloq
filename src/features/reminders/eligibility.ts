import { REMINDER_DEFAULTS } from '@/lib/pro-gate';
import { hasProAccess, type SubscriptionAccess } from '@/lib/subscription';
import { getDaysOverdue } from '@/lib/utils/overdue';

export type ReminderSkipReason =
  | 'pro_required'
  | 'disabled'
  | 'invalid_settings'
  | 'invoice_status'
  | 'not_overdue'
  | 'client_unavailable'
  | 'paid'
  | 'paused'
  | 'max_reached'
  | 'too_soon';

export type ReminderDecision = { eligible: true } | { eligible: false; reason: ReminderSkipReason };

export interface ReminderSettingsInput {
  enabled: boolean | null | undefined;
  frequencyDays: number | null | undefined;
  maxReminders: number | null | undefined;
}

export interface ReminderDecisionInput {
  today: string;
  now: Date;
  subscription: SubscriptionAccess | null | undefined;
  settings: ReminderSettingsInput | null | undefined;
  invoice: {
    status: string | null;
    dueDate: string;
    deletedAt: string | null;
    reminderCount: number | null;
    hasActivePayment: boolean;
    paused: boolean;
    clientActive: boolean;
  };
  lastReminderOn: string | null;
}

function isWholeAtLeastOne(value: number): boolean {
  return Number.isInteger(value) && value >= 1;
}

export function evaluateReminder(input: ReminderDecisionInput): ReminderDecision {
  const { today, now, subscription, settings, invoice, lastReminderOn } = input;
  const skip = (reason: ReminderSkipReason): ReminderDecision => ({ eligible: false, reason });

  if (!hasProAccess(subscription, now)) return skip('pro_required');
  if (!settings || settings.enabled !== true) return skip('disabled');

  const frequencyDays = settings.frequencyDays ?? REMINDER_DEFAULTS.frequencyDays;
  const maxReminders = settings.maxReminders ?? REMINDER_DEFAULTS.maxReminders;
  if (!isWholeAtLeastOne(frequencyDays) || !isWholeAtLeastOne(maxReminders)) {
    return skip('invalid_settings');
  }

  if (invoice.deletedAt) return skip('invoice_status');
  if (invoice.status !== 'sent' && invoice.status !== 'overdue') return skip('invoice_status');
  if (invoice.hasActivePayment) return skip('paid');
  if (invoice.paused) return skip('paused');
  if (!(invoice.dueDate.slice(0, 10) < today)) return skip('not_overdue');
  if (!invoice.clientActive) return skip('client_unavailable');
  if ((invoice.reminderCount ?? 0) >= maxReminders) return skip('max_reached');

  const reference = lastReminderOn ?? invoice.dueDate.slice(0, 10);
  if (getDaysOverdue(reference, today) < frequencyDays) return skip('too_soon');

  return { eligible: true };
}
