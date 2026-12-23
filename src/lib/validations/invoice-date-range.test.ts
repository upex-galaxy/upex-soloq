import { describe, expect, test } from 'bun:test';
import {
  DATE_RANGE_ORDER_MESSAGE,
  applyIssueDateRange,
  isValidIsoDay,
  parseInvoiceDateRange,
  sanitizeInvoiceDateRange,
  validateInvoiceDateRangeInput,
} from './invoice-date-range';

describe('isValidIsoDay', () => {
  test('accepts real calendar days including leap day', () => {
    expect(isValidIsoDay('2026-12-31')).toBe(true);
    expect(isValidIsoDay('2028-02-29')).toBe(true);
  });

  test('rejects year 0000 and accepts 0001 and 9999', () => {
    expect(isValidIsoDay('0000-01-01')).toBe(false);
    expect(isValidIsoDay('0000-12-31')).toBe(false);
    expect(isValidIsoDay('0001-01-01')).toBe(true);
    expect(isValidIsoDay('9999-12-31')).toBe(true);
  });

  test.each(['abc', '2026-13-45', '2026-12-31T23:59:59', '2027-02-29', '2026-1-1', ''])(
    'rejects %p',
    value => {
      expect(isValidIsoDay(value)).toBe(false);
    }
  );
});

describe('parseInvoiceDateRange', () => {
  test('accepts both ends, one end or none', () => {
    expect(parseInvoiceDateRange('2026-12-01', '2026-12-31')).toEqual({
      success: true,
      data: { dateFrom: '2026-12-01', dateTo: '2026-12-31' },
    });
    expect(parseInvoiceDateRange('2026-12-15', null)).toEqual({
      success: true,
      data: { dateFrom: '2026-12-15' },
    });
    expect(parseInvoiceDateRange(null, '2026-12-01')).toEqual({
      success: true,
      data: { dateTo: '2026-12-01' },
    });
    expect(parseInvoiceDateRange(null, null)).toEqual({ success: true, data: {} });
  });

  test('equal days are valid', () => {
    expect(parseInvoiceDateRange('2026-12-15', '2026-12-15').success).toBe(true);
  });

  test('rejects from later than to', () => {
    expect(parseInvoiceDateRange('2026-12-31', '2026-12-01').success).toBe(false);
  });

  test('rejects malformed dates', () => {
    expect(parseInvoiceDateRange('abc', null).success).toBe(false);
    expect(parseInvoiceDateRange('2026-13-45', null).success).toBe(false);
    expect(parseInvoiceDateRange(null, '2026-12-31T23:59:59').success).toBe(false);
  });

  test('treats empty strings as absent', () => {
    expect(parseInvoiceDateRange('', '')).toEqual({ success: true, data: {} });
  });
});

describe('sanitizeInvoiceDateRange', () => {
  test('keeps valid values', () => {
    expect(sanitizeInvoiceDateRange('2026-12-01', '2026-12-31')).toEqual({
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
    });
  });

  test('drops malformed values and keeps the valid side', () => {
    expect(sanitizeInvoiceDateRange('abc', '2026-12-31')).toEqual({
      dateFrom: undefined,
      dateTo: '2026-12-31',
    });
  });

  test('drops an inverted range', () => {
    expect(sanitizeInvoiceDateRange('2026-12-31', '2026-12-01')).toEqual({});
  });
});

describe('validateInvoiceDateRangeInput', () => {
  test('returns the message only when from is later than to', () => {
    expect(validateInvoiceDateRangeInput('2026-12-31', '2026-12-01')).toBe(DATE_RANGE_ORDER_MESSAGE);
    expect(validateInvoiceDateRangeInput('2026-12-01', '2026-12-31')).toBeNull();
    expect(validateInvoiceDateRangeInput('2026-12-15', '2026-12-15')).toBeNull();
    expect(validateInvoiceDateRangeInput('2026-12-15', '')).toBeNull();
    expect(validateInvoiceDateRangeInput('', '')).toBeNull();
  });
});

describe('applyIssueDateRange', () => {
  function recorder() {
    const calls: string[] = [];
    const q = {
      gte(column: string, value: string) {
        calls.push(`gte:${column}:${value}`);
        return q;
      },
      lte(column: string, value: string) {
        calls.push(`lte:${column}:${value}`);
        return q;
      },
    };
    return { q, calls };
  }

  test('applies inclusive bounds on issue_date', () => {
    const { q, calls } = recorder();
    applyIssueDateRange(q, { dateFrom: '2026-12-01', dateTo: '2026-12-31' });
    expect(calls).toEqual(['gte:issue_date:2026-12-01', 'lte:issue_date:2026-12-31']);
  });

  test('leaves the open side untouched', () => {
    const from = recorder();
    applyIssueDateRange(from.q, { dateFrom: '2026-12-15' });
    expect(from.calls).toEqual(['gte:issue_date:2026-12-15']);

    const to = recorder();
    applyIssueDateRange(to.q, { dateTo: '2026-12-01' });
    expect(to.calls).toEqual(['lte:issue_date:2026-12-01']);
  });

  test('does nothing without a range', () => {
    const { q, calls } = recorder();
    applyIssueDateRange(q, {});
    expect(calls).toEqual([]);
  });
});
