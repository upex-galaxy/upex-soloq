import { describe, expect, it } from 'bun:test';
import { buildPaymentMethodOptions } from './payment-method-options';

const CANONICAL = ['bank_transfer', 'paypal', 'mercado_pago', 'cash', 'other'];

function allValues(configured?: { type: string; label: string }[]): string[] {
  const { configured: c, others } = buildPaymentMethodOptions(configured);
  return [...c, ...others].map(o => o.value);
}

describe('buildPaymentMethodOptions', () => {
  it('returns the five canonical options when nothing is configured', () => {
    expect(allValues()).toEqual(CANONICAL);
    expect(allValues([])).toEqual(CANONICAL);
  });

  it('puts configured methods first and the rest after, each once', () => {
    const { configured, others } = buildPaymentMethodOptions([
      { type: 'paypal', label: 'PayPal (me@x.com)' },
    ]);
    expect(configured).toEqual([{ value: 'paypal', label: 'PayPal (me@x.com)' }]);
    expect(others.map(o => o.value)).toEqual(['bank_transfer', 'mercado_pago', 'cash', 'other']);
  });

  it('does not duplicate two configured methods of the same type', () => {
    const values = allValues([
      { type: 'bank_transfer', label: 'Banco A' },
      { type: 'bank_transfer', label: 'Banco B' },
    ]);
    expect(values).toHaveLength(5);
    expect(new Set(values).size).toBe(5);
    expect(buildPaymentMethodOptions([
      { type: 'bank_transfer', label: 'Banco A' },
      { type: 'bank_transfer', label: 'Banco B' },
    ]).configured).toEqual([{ value: 'bank_transfer', label: 'Banco A' }]);
  });

  it('ignores configured types outside the canonical set', () => {
    const values = allValues([{ type: 'crypto', label: 'Crypto' }]);
    expect(values).toEqual(CANONICAL);
  });

  it('always exposes exactly the five canonical values', () => {
    const values = allValues([
      { type: 'other', label: 'Otro' },
      { type: 'cash', label: 'Efectivo' },
      { type: 'cash', label: 'Efectivo 2' },
    ]);
    expect([...values].sort()).toEqual([...CANONICAL].sort());
  });
});
