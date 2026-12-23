import { describe, expect, test } from 'bun:test';
import { formatCalendarDate } from './date-format';

describe('formatCalendarDate', () => {
  test('keeps the stored calendar day for a date-only value', () => {
    expect(formatCalendarDate('2026-12-21')).toBe('Dec 21, 2026');
    expect(formatCalendarDate('2027-01-31')).toBe('Jan 31, 2027');
  });

  test('does not shift the day under a negative timezone offset', () => {
    const original = process.env.TZ;
    process.env.TZ = 'America/Mexico_City';
    try {
      expect(new Date('2026-12-21').getDate()).toBe(20);
      expect(formatCalendarDate('2026-12-21')).toBe('Dec 21, 2026');
      expect(formatCalendarDate('2027-01-31')).toBe('Jan 31, 2027');
    } finally {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    }
  });

  test('returns a dash for empty values', () => {
    expect(formatCalendarDate(null)).toBe('-');
    expect(formatCalendarDate('')).toBe('-');
  });

  test('returns the raw value when it is not a date', () => {
    expect(formatCalendarDate('not-a-date')).toBe('not-a-date');
  });
});
