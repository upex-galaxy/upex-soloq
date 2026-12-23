export type InvoiceSortColumn = 'total' | 'issue_date' | 'due_date';
export type InvoiceSortOrder = 'asc' | 'desc';

export interface InvoiceSort {
  sortBy: InvoiceSortColumn;
  sortOrder: InvoiceSortOrder;
}

const SORT_COLUMNS: readonly InvoiceSortColumn[] = ['total', 'issue_date', 'due_date'];

const FIRST_CLICK_ORDER: Record<InvoiceSortColumn, InvoiceSortOrder> = {
  total: 'desc',
  issue_date: 'desc',
  due_date: 'asc',
};

export function parseInvoiceSort(
  rawSortBy: string | null,
  rawSortOrder: string | null
): InvoiceSort | null {
  if (!rawSortBy || !SORT_COLUMNS.includes(rawSortBy as InvoiceSortColumn)) return null;
  return {
    sortBy: rawSortBy as InvoiceSortColumn,
    sortOrder: rawSortOrder === 'asc' ? 'asc' : 'desc',
  };
}

export function sanitizeInvoiceSortParams(
  rawSortBy: string | null,
  rawSortOrder: string | null
): { sortBy: string | null; sortOrder: string | null } {
  if (!rawSortBy || !SORT_COLUMNS.includes(rawSortBy as InvoiceSortColumn)) {
    return { sortBy: null, sortOrder: null };
  }
  const validOrder = rawSortOrder === 'asc' || rawSortOrder === 'desc';
  return { sortBy: rawSortBy, sortOrder: validOrder ? rawSortOrder : null };
}

export function getNextInvoiceSort(
  current: InvoiceSort | null,
  column: InvoiceSortColumn
): InvoiceSort {
  if (current && current.sortBy === column) {
    return { sortBy: column, sortOrder: current.sortOrder === 'asc' ? 'desc' : 'asc' };
  }
  return { sortBy: column, sortOrder: FIRST_CLICK_ORDER[column] };
}
