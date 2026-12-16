import { describe, expect, it } from 'bun:test';
import { isInvoiceOverdue } from './overdue';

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
