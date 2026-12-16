import { describe, expect, it } from 'bun:test';
import { getPaymentRejection, PAYABLE_INVOICE_STATUSES } from './payment-eligibility';

describe('getPaymentRejection', () => {
  it.each(['sent', 'overdue'])('allows %s invoices', (status) => {
    expect(getPaymentRejection(status)).toBeNull();
  });

  it.each(['draft', 'cancelled'])('rejects %s invoices', (status) => {
    expect(getPaymentRejection(status)).toBe('Solo se pueden pagar facturas enviadas o vencidas');
  });

  it('rejects already paid invoices with a specific message', () => {
    expect(getPaymentRejection('paid')).toBe('Esta factura ya está pagada');
  });

  it.each([null, undefined, '', 'unknown'])('rejects missing or unknown status %p', (status) => {
    expect(getPaymentRejection(status)).not.toBeNull();
  });

  it('exposes only sent and overdue as payable', () => {
    expect([...PAYABLE_INVOICE_STATUSES]).toEqual(['sent', 'overdue']);
  });
});
