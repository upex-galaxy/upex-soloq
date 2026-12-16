import { describe, expect, it } from 'bun:test';
import { paymentMethodTypeSchema } from './payment-method';

describe('paymentMethodTypeSchema', () => {
  it.each(['bank_transfer', 'paypal', 'mercado_pago', 'cash', 'other'])(
    'accepts canonical value %s',
    (value) => {
      expect(paymentMethodTypeSchema.safeParse(value).success).toBe(true);
    }
  );

  it.each(['bitcoin', '', 'CASH', 'Bank_Transfer', 'mercado-pago', ' cash'])(
    'rejects non-canonical value "%s"',
    (value) => {
      expect(paymentMethodTypeSchema.safeParse(value).success).toBe(false);
    }
  );
});
