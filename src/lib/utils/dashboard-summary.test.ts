import { describe, expect, it } from 'bun:test';
import { summarizeInvoices } from './dashboard-summary';

const NOW = new Date('2026-05-15T12:00:00Z');

function isoDaysFromToday(offset: number): string {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offset);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

describe('summarizeInvoices', () => {
  it('SQ-206: counts stored overdue invoices in pending and overdue totals', () => {
    const result = summarizeInvoices(
      [
        { total: 111.11, status: 'sent', issue_date: '2026-05-02', due_date: isoDaysFromToday(10) },
        { total: 222.22, status: 'overdue', issue_date: '2026-05-02', due_date: isoDaysFromToday(-5) },
        { total: 500, status: 'paid', issue_date: '2026-04-10', due_date: isoDaysFromToday(-40) },
        { total: 999, status: 'draft', issue_date: '2026-05-05', due_date: isoDaysFromToday(30) },
      ],
      NOW
    );

    expect(result.pending_total).toBe(333.33);
    expect(result.overdue_total).toBe(222.22);
    expect(result.overdue_count).toBe(1);
    expect(result.monthly_pending).toBe(333.33);
    expect(result.status_counts).toEqual({
      draft: 1,
      sent: 1,
      paid: 1,
      overdue: 1,
      cancelled: 0,
    });
  });

  it('counts a sent invoice past its due date as both pending and overdue', () => {
    const result = summarizeInvoices(
      [{ total: 100, status: 'sent', issue_date: '2026-05-02', due_date: isoDaysFromToday(-3) }],
      NOW
    );

    expect(result.pending_total).toBe(100);
    expect(result.overdue_total).toBe(100);
    expect(result.overdue_count).toBe(1);
    expect(result.status_counts).toEqual({
      draft: 0,
      sent: 0,
      paid: 0,
      overdue: 1,
      cancelled: 0,
    });
  });

  it('counts a stored overdue invoice without a due date', () => {
    const result = summarizeInvoices(
      [{ total: 75.5, status: 'overdue', issue_date: '2026-05-02', due_date: null }],
      NOW
    );

    expect(result.pending_total).toBe(75.5);
    expect(result.overdue_total).toBe(75.5);
    expect(result.overdue_count).toBe(1);
  });

  it('keeps paid, draft and cancelled invoices out of pending', () => {
    const result = summarizeInvoices(
      [
        { total: 500, status: 'paid', issue_date: '2026-05-02', due_date: isoDaysFromToday(-10) },
        { total: 999, status: 'draft', issue_date: '2026-05-02', due_date: isoDaysFromToday(10) },
        { total: 250, status: 'cancelled', issue_date: '2026-05-02', due_date: isoDaysFromToday(-10) },
      ],
      NOW
    );

    expect(result.pending_total).toBe(0);
    expect(result.overdue_total).toBe(0);
    expect(result.overdue_count).toBe(0);
    expect(result.monthly_pending).toBe(0);
  });

  it('only adds invoices issued this month to monthly pending', () => {
    const result = summarizeInvoices(
      [
        { total: 100, status: 'sent', issue_date: '2026-05-02', due_date: isoDaysFromToday(10) },
        { total: 40, status: 'sent', issue_date: '2026-04-29', due_date: isoDaysFromToday(10) },
      ],
      NOW
    );

    expect(result.pending_total).toBe(140);
    expect(result.monthly_pending).toBe(100);
  });
});
