/**
 * Overdue detection utilities
 *
 * Overdue is mostly DERIVED, but the `overdue` enum value is also written:
 * reverting a payment on an already past-due invoice stores it (see
 * /api/invoices/[id]/revert-payment), and seeded data may carry it directly.
 * Consumers MUST accept both forms.
 *
 * Rule: an invoice is overdue when status = 'overdue', or status = 'sent' AND
 * due_date < today. due_date = today is NOT overdue (it's the last day to pay).
 *
 * This module is the single source of truth for:
 * - client-side detection (`isInvoiceOverdue`)
 * - server-side Postgres query predicates (`OVERDUE_PG_PREDICATE`,
 *   `todayIsoDate`, `applyOverdueFilter`)
 * - urgency ordering (`urgencyScore`, `sortByUrgency`)
 */
export type OverdueInvoiceShape = {
  status: string | null;
  due_date: string | null;
  created_at?: string | null;
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: string | null | undefined): value is string {
  if (!value || !ISO_DATE_PATTERN.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  return parsed.getUTCFullYear() === y && parsed.getUTCMonth() === m - 1 && parsed.getUTCDate() === d;
}

export function calendarDate(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function utcCalendarDate(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function dayNumber(isoDate: string): number {
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / MS_PER_DAY);
}

export function resolveClientToday(candidate: unknown, now: Date = new Date()): string {
  const utc = utcCalendarDate(now);
  if (typeof candidate !== 'string' || !isIsoDate(candidate)) return utc;
  return Math.abs(dayNumber(candidate) - dayNumber(utc)) > 1 ? utc : candidate;
}

export function revertedInvoiceStatus(dueDate: string | null, today: string): 'sent' | 'overdue' {
  return isInvoiceOverdue('sent', dueDate, today) ? 'overdue' : 'sent';
}

/**
 * Check if an invoice is overdue based on status and due date (client-safe).
 * `today` is a YYYY-MM-DD calendar date; it defaults to the machine's local day.
 */
export function isInvoiceOverdue(
  status: string | null,
  dueDate: string | null,
  today: string = calendarDate()
): boolean {
  if (status === 'overdue') return true;
  if (status !== 'sent' || !dueDate) return false;
  return dueDate.slice(0, 10) < today;
}

/**
 * Get the number of days an invoice is overdue
 * Returns 0 if not overdue
 */
export function getDaysOverdue(dueDate: string | null, today: string = calendarDate()): number {
  if (!dueDate) return 0;
  return Math.max(0, dayNumber(today) - dayNumber(dueDate));
}

/**
 * Get the effective display status for an invoice
 * Returns 'overdue' for sent invoices past due date
 */
export function getEffectiveStatus(
  status: string | null,
  dueDate: string | null,
  today: string = calendarDate()
): string {
  if (isInvoiceOverdue(status, dueDate, today)) return 'overdue';
  return status || 'draft';
}

/**
 * Format days overdue as human-readable text
 */
export function formatDaysOverdue(days: number): string {
  if (days <= 0) return '';
  return `${days} day${days !== 1 ? 's' : ''} overdue`;
}

// =============================================================================
// Server-side helpers (Postgres / PostgREST)
// =============================================================================

/**
 * Return today's date in ISO (YYYY-MM-DD) form, in the server's local TZ.
 * Matches how `due_date` (a DATE column) is compared in Postgres.
 */
export function todayIsoDate(): string {
  return calendarDate();
}

/**
 * Raw SQL predicate equivalent to `isInvoiceOverdue` for use in server-side
 * SQL (RPCs, views, generated columns). Exported as a string constant so
 * call sites share a literal definition.
 *
 * NOTE: expects `CURRENT_DATE` to be evaluated by Postgres.
 */
export const OVERDUE_PG_PREDICATE =
  "(status = 'overdue' OR (status = 'sent' AND due_date < CURRENT_DATE))";

/**
 * Apply an "overdue" filter to a PostgREST-style filter builder: invoices stored
 * as 'overdue' plus 'sent' invoices whose due_date is before `today`. Both forms
 * must be matched, as `isInvoiceOverdue` does.
 *
 * Usage:
 *   let q = supabase.from('invoices').select('total').is('deleted_at', null);
 *   q = applyOverdueFilter(q, utcCalendarDate());
 *   const { data } = await q;
 */
export function applyOverdueFilter<Q extends { or: (filters: string) => Q }>(
  query: Q,
  today: string = todayIsoDate()
): Q {
  return query.or(`status.eq.overdue,and(status.eq.sent,due_date.lt.${today})`);
}

// =============================================================================
// Urgency ordering
// =============================================================================

/**
 * Score an invoice for urgency. Higher = more urgent.
 *
 * Ranking rules (highest to lowest):
 *  1. Overdue invoices — ranked by days overdue (more days = more urgent).
 *  2. Sent-but-not-overdue — ranked by proximity of due_date (sooner = more urgent).
 *  3. Everything else (draft, paid, cancelled) — lowest priority, tied by `created_at`.
 *
 * This encodes "what should the user look at first" rather than raw time.
 */
export function urgencyScore(invoice: OverdueInvoiceShape): number {
  const status = invoice.status;
  const dueDate = invoice.due_date;

  // Tier 1: overdue (status=sent AND past-due)
  if (isInvoiceOverdue(status, dueDate)) {
    // 1_000_000 base + days overdue so older-overdue sorts above newer-overdue
    return 1_000_000 + getDaysOverdue(dueDate);
  }

  // Tier 2: sent but not yet overdue — rank by nearness to due_date
  if (status === 'sent' && dueDate) {
    const daysUntilDue = Math.max(0, dayNumber(dueDate) - dayNumber(calendarDate()));
    // 500_000 base, subtract days so closer dates score higher
    return 500_000 - daysUntilDue;
  }

  // Tier 3: everything else — recency as a weak tiebreaker
  const createdAt = invoice.created_at;
  if (createdAt) {
    // Add milliseconds since epoch / 1e6 so recent items score slightly higher,
    // but never high enough to beat tiers 1 or 2.
    return Math.floor(new Date(createdAt).getTime() / 1_000_000);
  }
  return 0;
}

/**
 * Sort invoices in place by urgency (descending). Non-mutating variant:
 * pass a copy if you need to preserve the original order.
 */
export function sortByUrgency<T extends OverdueInvoiceShape>(invoices: T[]): T[] {
  return [...invoices].sort((a, b) => urgencyScore(b) - urgencyScore(a));
}
