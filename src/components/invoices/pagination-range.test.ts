import { describe, expect, it } from 'bun:test';
import { formatPaginationRange } from './pagination-range';

describe('formatPaginationRange', () => {
  it('reads the first page range', () => {
    expect(formatPaginationRange({ page: 1, limit: 10, total: 183 })).toBe(
      'Mostrando 1-10 de 183 facturas'
    );
  });

  it('caps the end at total on the last page', () => {
    expect(formatPaginationRange({ page: 19, limit: 10, total: 183 })).toBe(
      'Mostrando 181-183 de 183 facturas'
    );
  });

  it('reads a full last page', () => {
    expect(formatPaginationRange({ page: 2, limit: 10, total: 20 })).toBe(
      'Mostrando 11-20 de 20 facturas'
    );
  });

  it('reads zero when the page is beyond the last one', () => {
    expect(formatPaginationRange({ page: 99, limit: 10, total: 183 })).toBe(
      'Mostrando 0 de 183 facturas'
    );
  });

  it('reads zero when there are no invoices', () => {
    expect(formatPaginationRange({ page: 1, limit: 10, total: 0 })).toBe(
      'Mostrando 0 de 0 facturas'
    );
  });
});
