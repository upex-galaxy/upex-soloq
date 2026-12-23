import { describe, expect, it } from 'bun:test';
import { getNextInvoiceSort, parseInvoiceSort } from './invoice-sort';

describe('parseInvoiceSort', () => {
  it('returns null when no sort is in the URL', () => {
    expect(parseInvoiceSort(null, null)).toBeNull();
  });

  it('accepts the three offered columns with an explicit order', () => {
    expect(parseInvoiceSort('total', 'asc')).toEqual({ sortBy: 'total', sortOrder: 'asc' });
    expect(parseInvoiceSort('issue_date', 'desc')).toEqual({
      sortBy: 'issue_date',
      sortOrder: 'desc',
    });
    expect(parseInvoiceSort('due_date', 'asc')).toEqual({ sortBy: 'due_date', sortOrder: 'asc' });
  });

  it('sorts descending when sortBy comes alone', () => {
    expect(parseInvoiceSort('due_date', null)).toEqual({ sortBy: 'due_date', sortOrder: 'desc' });
  });

  it('ignores sortOrder when sortBy is missing', () => {
    expect(parseInvoiceSort(null, 'asc')).toBeNull();
  });

  it('falls back to descending for an invalid sortOrder', () => {
    expect(parseInvoiceSort('total', 'sideways')).toEqual({ sortBy: 'total', sortOrder: 'desc' });
  });

  it('falls back to the default for columns the API accepts but the list does not offer', () => {
    expect(parseInvoiceSort('urgency', 'asc')).toBeNull();
    expect(parseInvoiceSort('status', 'asc')).toBeNull();
    expect(parseInvoiceSort('invoice_number', 'asc')).toBeNull();
    expect(parseInvoiceSort('created_at', 'asc')).toBeNull();
  });

  it('falls back to the default for unknown values', () => {
    expect(parseInvoiceSort('banana', 'asc')).toBeNull();
    expect(parseInvoiceSort('', 'asc')).toBeNull();
  });
});

describe('getNextInvoiceSort', () => {
  it('starts Total with the largest first', () => {
    expect(getNextInvoiceSort(null, 'total')).toEqual({ sortBy: 'total', sortOrder: 'desc' });
  });

  it('starts Fecha with the newest first', () => {
    expect(getNextInvoiceSort(null, 'issue_date')).toEqual({
      sortBy: 'issue_date',
      sortOrder: 'desc',
    });
  });

  it('starts Vencimiento with the earliest first', () => {
    expect(getNextInvoiceSort(null, 'due_date')).toEqual({ sortBy: 'due_date', sortOrder: 'asc' });
  });

  it('flips the direction when the active column is clicked again', () => {
    expect(getNextInvoiceSort({ sortBy: 'total', sortOrder: 'desc' }, 'total')).toEqual({
      sortBy: 'total',
      sortOrder: 'asc',
    });
    expect(getNextInvoiceSort({ sortBy: 'due_date', sortOrder: 'asc' }, 'due_date')).toEqual({
      sortBy: 'due_date',
      sortOrder: 'desc',
    });
  });

  it('uses the first-click direction of the new column when switching columns', () => {
    expect(getNextInvoiceSort({ sortBy: 'total', sortOrder: 'asc' }, 'due_date')).toEqual({
      sortBy: 'due_date',
      sortOrder: 'asc',
    });
    expect(getNextInvoiceSort({ sortBy: 'due_date', sortOrder: 'desc' }, 'issue_date')).toEqual({
      sortBy: 'issue_date',
      sortOrder: 'desc',
    });
  });
});
