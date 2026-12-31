import { describe, expect, it } from 'bun:test';
import {
  applyOverdueFilter,
  calendarDate,
  getDaysOverdue,
  getEffectiveStatus,
  isInvoiceOverdue,
  isIsoDate,
  resolveClientToday,
  revertedInvoiceStatus,
  utcCalendarDate,
} from './overdue';

function isoDaysFromToday(offset: number): string {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offset);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

describe('isInvoiceOverdue', () => {
  it('treats a stored overdue status as overdue', () => {
    expect(isInvoiceOverdue('overdue', isoDaysFromToday(-5))).toBe(true);
    expect(isInvoiceOverdue('overdue', null)).toBe(true);
  });

  it('treats a sent invoice past its due date as overdue', () => {
    expect(isInvoiceOverdue('sent', isoDaysFromToday(-3))).toBe(true);
  });

  it('leaves sent invoices that are not yet due alone', () => {
    expect(isInvoiceOverdue('sent', isoDaysFromToday(3))).toBe(false);
    expect(isInvoiceOverdue('sent', null)).toBe(false);
  });

  it('never marks paid, draft or cancelled invoices as overdue', () => {
    expect(isInvoiceOverdue('paid', isoDaysFromToday(-10))).toBe(false);
    expect(isInvoiceOverdue('draft', isoDaysFromToday(-10))).toBe(false);
    expect(isInvoiceOverdue('cancelled', isoDaysFromToday(-10))).toBe(false);
  });
});

describe('day boundary', () => {
  it('does not mark an invoice due today as overdue, and does the next day', () => {
    expect(isInvoiceOverdue('sent', '2027-01-15', '2027-01-15')).toBe(false);
    expect(isInvoiceOverdue('sent', '2027-01-15', '2027-01-16')).toBe(true);
    expect(isInvoiceOverdue('sent', '2027-01-14', '2027-01-15')).toBe(true);
  });

  it('keeps the label as sent on the due date and overdue after it', () => {
    expect(getEffectiveStatus('sent', '2027-01-15', '2027-01-15')).toBe('sent');
    expect(getEffectiveStatus('sent', '2027-01-15', '2027-01-16')).toBe('overdue');
  });

  it('counts whole days overdue', () => {
    expect(getDaysOverdue('2027-01-10', '2027-01-15')).toBe(5);
    expect(getDaysOverdue('2027-01-15', '2027-01-15')).toBe(0);
    expect(getDaysOverdue('2027-01-20', '2027-01-15')).toBe(0);
  });

  it('validates calendar dates', () => {
    expect(isIsoDate('2027-01-15')).toBe(true);
    expect(isIsoDate('2027-02-30')).toBe(false);
    expect(isIsoDate('15/01/2027')).toBe(false);
    expect(isIsoDate(null)).toBe(false);
  });

  it('is not overdue on the due day in any timezone west or east of UTC', () => {
    const original = process.env.TZ;
    try {
      for (const tz of ['America/Argentina/Buenos_Aires', 'America/Los_Angeles', 'UTC', 'Asia/Tokyo', 'Pacific/Kiritimati']) {
        process.env.TZ = tz;
        const morning = new Date(2027, 0, 15, 8, 0, 0);
        const night = new Date(2027, 0, 15, 22, 30, 0);
        expect(calendarDate(morning)).toBe('2027-01-15');
        expect(calendarDate(night)).toBe('2027-01-15');
        expect(isInvoiceOverdue('sent', '2027-01-15', calendarDate(morning))).toBe(false);
        expect(isInvoiceOverdue('sent', '2027-01-15', calendarDate(night))).toBe(false);
        const nextDay = new Date(2027, 0, 16, 0, 5, 0);
        expect(isInvoiceOverdue('sent', '2027-01-15', calendarDate(nextDay))).toBe(true);
      }
    } finally {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    }
  });

  it('defaults the API day to UTC', () => {
    expect(utcCalendarDate(new Date('2027-01-15T23:30:00Z'))).toBe('2027-01-15');
    expect(utcCalendarDate(new Date('2027-01-16T00:30:00Z'))).toBe('2027-01-16');
  });
});

describe('resolveClientToday', () => {
  const now = new Date('2027-01-15T02:00:00Z');

  it('uses the client date when it is within one day of the UTC date', () => {
    expect(resolveClientToday('2027-01-14', now)).toBe('2027-01-14');
    expect(resolveClientToday('2027-01-15', now)).toBe('2027-01-15');
    expect(resolveClientToday('2027-01-16', now)).toBe('2027-01-16');
  });

  it('falls back to the UTC date when missing, invalid or too far away', () => {
    expect(resolveClientToday(undefined, now)).toBe('2027-01-15');
    expect(resolveClientToday(null, now)).toBe('2027-01-15');
    expect(resolveClientToday(20270114, now)).toBe('2027-01-15');
    expect(resolveClientToday('2027-02-30', now)).toBe('2027-01-15');
    expect(resolveClientToday('15/01/2027', now)).toBe('2027-01-15');
    expect(resolveClientToday('2027-01-13', now)).toBe('2027-01-15');
    expect(resolveClientToday('2027-01-17', now)).toBe('2027-01-15');
  });
});

describe('revertedInvoiceStatus', () => {
  it('returns sent when due today', () => {
    expect(revertedInvoiceStatus('2027-01-15', '2027-01-15')).toBe('sent');
  });

  it('returns overdue when due yesterday', () => {
    expect(revertedInvoiceStatus('2027-01-14', '2027-01-15')).toBe('overdue');
  });

  it('returns sent when there is no due date or it is in the future', () => {
    expect(revertedInvoiceStatus(null, '2027-01-15')).toBe('sent');
    expect(revertedInvoiceStatus('2027-01-16', '2027-01-15')).toBe('sent');
  });

  it('west of UTC on the evening of the due date stays sent', () => {
    const serverNow = new Date('2027-01-16T02:00:00Z');
    const today = resolveClientToday('2027-01-15', serverNow);
    expect(revertedInvoiceStatus('2027-01-15', today)).toBe('sent');
    expect(revertedInvoiceStatus('2027-01-15', resolveClientToday('2027-01-16', serverNow))).toBe('overdue');
  });

  it('east of UTC after the due date ended locally is overdue', () => {
    const serverNow = new Date('2027-01-15T20:00:00Z');
    const today = resolveClientToday('2027-01-16', serverNow);
    expect(revertedInvoiceStatus('2027-01-15', today)).toBe('overdue');
  });

  it('invalid client input uses the UTC date', () => {
    const serverNow = new Date('2027-01-16T02:00:00Z');
    const today = resolveClientToday('garbage', serverNow);
    expect(revertedInvoiceStatus('2027-01-15', today)).toBe('overdue');
  });
});

describe('applyOverdueFilter', () => {
  it('matches stored overdue invoices and sent invoices past their due date', () => {
    const calls: string[] = [];
    const query = {
      or(filters: string) {
        calls.push(filters);
        return query;
      },
    };
    applyOverdueFilter(query, '2027-01-22');
    expect(calls).toEqual(['status.eq.overdue,and(status.eq.sent,due_date.lt.2027-01-22)']);
  });
});
