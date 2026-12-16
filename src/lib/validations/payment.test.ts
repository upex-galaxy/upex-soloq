import { describe, expect, test } from 'bun:test';
import {
  createPaymentDateSchema,
  getLocalToday,
  getMaxPaymentDate,
  paymentDateSchema,
  paymentNotesSchema,
} from './payment';

const shiftDays = (days: number) => {
  const d = new Date(Date.now() + days * 86_400_000);
  return d.toISOString().slice(0, 10);
};

describe('paymentNotesSchema', () => {
  test('accepts exactly 500 chars', () => {
    expect(paymentNotesSchema.safeParse('a'.repeat(500)).success).toBe(true);
  });

  test('rejects 501 chars', () => {
    expect(paymentNotesSchema.safeParse('a'.repeat(501)).success).toBe(false);
  });

  test('accepts undefined and null', () => {
    expect(paymentNotesSchema.safeParse(undefined).success).toBe(true);
    expect(paymentNotesSchema.safeParse(null).success).toBe(true);
  });
});

describe('paymentDateSchema', () => {
  test('rejects empty date', () => {
    expect(paymentDateSchema.safeParse('').success).toBe(false);
  });

  test('rejects missing date', () => {
    expect(paymentDateSchema.safeParse(undefined).success).toBe(false);
  });

  test('rejects future date', () => {
    expect(paymentDateSchema.safeParse(shiftDays(5)).success).toBe(false);
  });

  test('accepts today', () => {
    expect(paymentDateSchema.safeParse(getLocalToday()).success).toBe(true);
    expect(paymentDateSchema.safeParse(shiftDays(0)).success).toBe(true);
  });

  test('accepts a past date', () => {
    expect(paymentDateSchema.safeParse(shiftDays(-30)).success).toBe(true);
  });

  test('rejects impossible calendar date', () => {
    expect(paymentDateSchema.safeParse('2026-02-31').success).toBe(false);
  });

  test('tolerates timezone ahead of UTC', () => {
    const now = new Date('2026-12-15T23:00:00Z');
    expect(getMaxPaymentDate(now)).toBe('2026-12-16');
    const schema = createPaymentDateSchema(() => getMaxPaymentDate(now));
    expect(schema.safeParse('2026-12-16').success).toBe(true);
    expect(schema.safeParse('2026-12-17').success).toBe(false);
  });
});
