import { describe, expect, it } from 'bun:test';
import {
  FREQUENCY_MAX_MESSAGE,
  FREQUENCY_MIN_MESSAGE,
  MAX_REMINDERS_MAX_MESSAGE,
  MAX_REMINDERS_MIN_MESSAGE,
  WHOLE_NUMBER_MESSAGE,
  planReminderSave,
  validateReminderNumbers,
} from './reminder-settings';

describe('validateReminderNumbers', () => {
  it.each([
    [1, 1],
    [7, 5],
    [4, 9],
    [30, 10],
    ['2', ' 3 '],
    ['07', '03'],
  ])('accepts frequency %p and maximum %p', (frequency, maxReminders) => {
    const result = validateReminderNumbers(frequency, maxReminders);
    expect('values' in result).toBe(true);
  });

  it.each([
    [0, FREQUENCY_MIN_MESSAGE],
    [-1, FREQUENCY_MIN_MESSAGE],
    [31, FREQUENCY_MAX_MESSAGE],
    [45, FREQUENCY_MAX_MESSAGE],
    ['99999999999', FREQUENCY_MAX_MESSAGE],
    ['-99999999999', FREQUENCY_MIN_MESSAGE],
  ])('rejects frequency %p with its range message', (frequency, message) => {
    expect(validateReminderNumbers(frequency, 3)).toEqual({ errors: { frequency: message } });
  });

  it.each([
    [0, MAX_REMINDERS_MIN_MESSAGE],
    [-1, MAX_REMINDERS_MIN_MESSAGE],
    [11, MAX_REMINDERS_MAX_MESSAGE],
    [15, MAX_REMINDERS_MAX_MESSAGE],
  ])('rejects maximum %p with its range message', (maxReminders, message) => {
    expect(validateReminderNumbers(7, maxReminders)).toEqual({ errors: { maxReminders: message } });
  });

  it.each(['', '   ', '7.5', 'abc', '1e1', '+5', '5 days', null, undefined, 7.5, true, [], {}, NaN].map(v => [v]))(
    'rejects %p as not a whole number',
    raw => {
      expect(validateReminderNumbers(raw, 3)).toEqual({ errors: { frequency: WHOLE_NUMBER_MESSAGE } });
      expect(validateReminderNumbers(7, raw)).toEqual({ errors: { maxReminders: WHOLE_NUMBER_MESSAGE } });
    }
  );

  it('reports both fields when both are invalid', () => {
    expect(validateReminderNumbers(0, 11)).toEqual({
      errors: { frequency: FREQUENCY_MIN_MESSAGE, maxReminders: MAX_REMINDERS_MAX_MESSAGE },
    });
  });
});

describe('planReminderSave', () => {
  const valid = { frequency: '5', maxReminders: '4' };

  it('saves all three values when valid, on or off', () => {
    expect(planReminderSave({ enabled: true, ...valid, previousEnabled: false })).toEqual({
      kind: 'save_all',
      values: { enabled: true, frequencyDays: 5, maxReminders: 4 },
    });
    expect(planReminderSave({ enabled: false, ...valid, previousEnabled: true })).toEqual({
      kind: 'save_all',
      values: { enabled: false, frequencyDays: 5, maxReminders: 4 },
    });
  });

  it('turns off only when it was on and a value is invalid', () => {
    expect(planReminderSave({ enabled: false, frequency: '45', maxReminders: '4', previousEnabled: true })).toEqual({
      kind: 'turn_off_only',
    });
  });

  it('rejects invalid values when staying off', () => {
    const plan = planReminderSave({ enabled: false, frequency: '45', maxReminders: '4', previousEnabled: false });
    expect(plan.kind).toBe('invalid');
  });

  it('rejects invalid values when on', () => {
    expect(planReminderSave({ enabled: true, frequency: '5', maxReminders: '15', previousEnabled: true })).toEqual({
      kind: 'invalid',
      errors: { maxReminders: MAX_REMINDERS_MAX_MESSAGE },
    });
  });
});
