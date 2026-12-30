import type { Invoice, InvoiceStatus } from '@/lib/types';
import { isInvoiceOverdue } from './overdue';

export interface InvoiceHistorySummary {
  totalInvoiced: number;
  totalPaid: number;
  totalPending: number;
  totalOverdue: number;
}

/**
 * Calculate invoice totals by status
 * - Total Invoiced: sent + paid + overdue (excludes draft and cancelled)
 * - Total Paid: sum of paid invoices
 * - Total Pending: sent + overdue (awaiting payment)
 * - Total Overdue: stored overdue + sent with due_date before `today`
 */
export function calculateInvoiceHistorySummary(
  invoices: Pick<Invoice, 'total' | 'status' | 'due_date'>[],
  today: string
): InvoiceHistorySummary {
  const COUNTABLE_STATUSES: InvoiceStatus[] = ['sent', 'paid', 'overdue'];
  const PAID_STATUSES: InvoiceStatus[] = ['paid'];
  const PENDING_STATUSES: InvoiceStatus[] = ['sent', 'overdue'];

  let totalInvoiced = 0;
  let totalPaid = 0;
  let totalPending = 0;
  let totalOverdue = 0;

  for (const invoice of invoices) {
    const total = Number(invoice.total) || 0;
    const status = invoice.status;

    // Skip invoices without status (shouldn't happen, but handle gracefully)
    if (!status) continue;

    if (COUNTABLE_STATUSES.includes(status)) {
      totalInvoiced += total;
    }

    if (PAID_STATUSES.includes(status)) {
      totalPaid += total;
    }

    if (PENDING_STATUSES.includes(status)) {
      totalPending += total;
    }

    if (isInvoiceOverdue(status, invoice.due_date, today)) {
      totalOverdue += total;
    }
  }

  // Round to 2 decimal places
  return {
    totalInvoiced: Math.round(totalInvoiced * 100) / 100,
    totalPaid: Math.round(totalPaid * 100) / 100,
    totalPending: Math.round(totalPending * 100) / 100,
    totalOverdue: Math.round(totalOverdue * 100) / 100,
  };
}
