import { describe, expect, it } from 'bun:test';
import { calculateInvoiceHistorySummary } from './client-invoice-summary';

const TODAY = '2027-01-15';

function row(total: number, status: 'draft' | 'sent' | 'paid' | 'overdue' | 'cancelled', due: string) {
  return { total, status, due_date: due };
}

describe('calculateInvoiceHistorySummary', () => {
  it('AC1/AC6: adds overdue invoices and keeps them inside pending', () => {
    const result = calculateInvoiceHistorySummary(
      [row(500, 'sent', '2027-01-10'), row(250.5, 'sent', '2027-01-14'), row(300, 'sent', '2027-01-20')],
      TODAY
    );
    expect(result.totalOverdue).toBe(750.5);
    expect(result.totalPending).toBe(1050.5);
    expect(result.totalInvoiced).toBe(1050.5);
    expect(result.totalPaid).toBe(0);
  });

  it('AC2: an invoice due today is not overdue and one due yesterday is', () => {
    expect(calculateInvoiceHistorySummary([row(400, 'sent', '2027-01-15')], '2027-01-15').totalOverdue).toBe(0);
    expect(calculateInvoiceHistorySummary([row(400, 'sent', '2027-01-15')], '2027-01-16').totalOverdue).toBe(400);
  });

  it.each(['draft', 'paid', 'cancelled'] as const)('AC3: never counts a %s invoice', status => {
    expect(calculateInvoiceHistorySummary([row(100, status, '2027-01-10')], TODAY).totalOverdue).toBe(0);
  });

  it('AC4: shows zero with no invoices or only future due dates', () => {
    expect(calculateInvoiceHistorySummary([], TODAY).totalOverdue).toBe(0);
    expect(calculateInvoiceHistorySummary([row(80, 'sent', '2027-01-16')], TODAY).totalOverdue).toBe(0);
  });

  it('counts stored overdue invoices together with derived ones', () => {
    const result = calculateInvoiceHistorySummary(
      [row(100, 'overdue', '2027-01-30'), row(50, 'sent', '2027-01-01')],
      TODAY
    );
    expect(result.totalOverdue).toBe(150);
  });

  it('rounds the total to two decimals', () => {
    const result = calculateInvoiceHistorySummary(
      [row(0.1, 'sent', '2027-01-01'), row(0.2, 'sent', '2027-01-01')],
      TODAY
    );
    expect(result.totalOverdue).toBe(0.3);
  });
});
