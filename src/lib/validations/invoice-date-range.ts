import { z } from 'zod';

export const DATE_RANGE_ORDER_MESSAGE = 'La fecha inicial no puede ser posterior a la final';
export const INVALID_DATE_RANGE_ERROR = 'Datos inválidos';

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDay(value: string): boolean {
  if (!ISO_DAY.test(value) || value < '0001-01-01') return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

const isoDaySchema = z.string().refine(isValidIsoDay, { message: 'Fecha inválida' });

export const invoiceDateRangeSchema = z
  .object({
    dateFrom: isoDaySchema.optional(),
    dateTo: isoDaySchema.optional(),
  })
  .refine(range => !range.dateFrom || !range.dateTo || range.dateFrom <= range.dateTo, {
    message: DATE_RANGE_ORDER_MESSAGE,
    path: ['dateFrom'],
  });

export interface InvoiceDateRange {
  dateFrom?: string;
  dateTo?: string;
}

function nonEmpty(value: string | null | undefined): string | undefined {
  return value ? value : undefined;
}

export function parseInvoiceDateRange(
  dateFrom: string | null | undefined,
  dateTo: string | null | undefined
): { success: true; data: InvoiceDateRange } | { success: false } {
  const result = invoiceDateRangeSchema.safeParse({
    dateFrom: nonEmpty(dateFrom),
    dateTo: nonEmpty(dateTo),
  });
  if (!result.success) return { success: false };
  return { success: true, data: result.data };
}

export function sanitizeInvoiceDateRange(
  dateFrom: string | null | undefined,
  dateTo: string | null | undefined
): InvoiceDateRange {
  const from = dateFrom && isValidIsoDay(dateFrom) ? dateFrom : undefined;
  const to = dateTo && isValidIsoDay(dateTo) ? dateTo : undefined;
  if (from && to && from > to) return {};
  return { dateFrom: from, dateTo: to };
}

export function validateInvoiceDateRangeInput(dateFrom: string, dateTo: string): string | null {
  if (dateFrom && dateTo && dateFrom > dateTo) return DATE_RANGE_ORDER_MESSAGE;
  return null;
}

interface IssueDateFilterable<Q> {
  gte: (column: string, value: string) => Q;
  lte: (column: string, value: string) => Q;
}

export function applyIssueDateRange<Q extends IssueDateFilterable<Q>>(
  query: Q,
  range: InvoiceDateRange
): Q {
  let next = query;
  if (range.dateFrom) next = next.gte('issue_date', range.dateFrom);
  if (range.dateTo) next = next.lte('issue_date', range.dateTo);
  return next;
}
