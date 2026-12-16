import type { DashboardSummary } from '@/lib/types';
import { isInvoiceOverdue } from './overdue';

export type InvoiceAggregationRow = {
  total: number | null;
  status: string | null;
  issue_date: string | null;
  due_date: string | null;
};

export type InvoiceAggregates = Pick<
  DashboardSummary,
  'pending_total' | 'overdue_total' | 'overdue_count' | 'status_counts' | 'monthly_pending'
>;

const round2 = (value: number): number => Math.round(value * 100) / 100;

export function summarizeInvoices(
  rows: InvoiceAggregationRow[],
  now: Date = new Date()
): InvoiceAggregates {
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999)
    .toISOString()
    .split('T')[0];

  let pendingTotal = 0;
  let overdueTotal = 0;
  let overdueCount = 0;
  let monthlyPending = 0;
  const statusCounts = {
    draft: 0,
    sent: 0,
    paid: 0,
    overdue: 0,
    cancelled: 0,
  };

  for (const row of rows) {
    const status = row.status as keyof typeof statusCounts;
    const total = row.total ?? 0;
    const overdue = isInvoiceOverdue(row.status, row.due_date);

    if (overdue) {
      statusCounts.overdue++;
    } else if (status in statusCounts) {
      statusCounts[status]++;
    }

    if (status === 'sent' || status === 'overdue') {
      pendingTotal += total;

      if (row.issue_date && row.issue_date >= monthStart && row.issue_date <= monthEnd) {
        monthlyPending += total;
      }
    }

    if (overdue) {
      overdueTotal += total;
      overdueCount++;
    }
  }

  return {
    pending_total: round2(pendingTotal),
    overdue_total: round2(overdueTotal),
    overdue_count: overdueCount,
    status_counts: statusCounts,
    monthly_pending: round2(monthlyPending),
  };
}
