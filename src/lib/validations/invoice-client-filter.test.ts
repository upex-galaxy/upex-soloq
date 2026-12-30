import { describe, expect, test } from 'bun:test';
import {
  applyInvoiceClientFilter,
  filterClientOptions,
  parseInvoiceClientId,
  sanitizeInvoiceClientId,
} from './invoice-client-filter';

const VALID_ID = '3f2b8c1e-5d4a-4b7e-9a10-0c6d2e8f1a42';

describe('parseInvoiceClientId', () => {
  test('treats missing and empty values as no filter', () => {
    expect(parseInvoiceClientId(null)).toEqual({ success: true, data: undefined });
    expect(parseInvoiceClientId(undefined)).toEqual({ success: true, data: undefined });
    expect(parseInvoiceClientId('')).toEqual({ success: true, data: undefined });
  });

  test('accepts a uuid', () => {
    expect(parseInvoiceClientId(VALID_ID)).toEqual({ success: true, data: VALID_ID });
  });

  test('rejects malformed values', () => {
    expect(parseInvoiceClientId('abc')).toEqual({ success: false });
    expect(parseInvoiceClientId('123')).toEqual({ success: false });
    expect(parseInvoiceClientId(`${VALID_ID}x`)).toEqual({ success: false });
  });
});

describe('sanitizeInvoiceClientId', () => {
  test('keeps a valid uuid and drops everything else', () => {
    expect(sanitizeInvoiceClientId(VALID_ID)).toBe(VALID_ID);
    expect(sanitizeInvoiceClientId('abc')).toBeUndefined();
    expect(sanitizeInvoiceClientId('')).toBeUndefined();
    expect(sanitizeInvoiceClientId(null)).toBeUndefined();
  });
});

describe('applyInvoiceClientFilter', () => {
  function recorder() {
    const calls: [string, string][] = [];
    const query = {
      eq(column: string, value: string) {
        calls.push([column, value]);
        return query;
      },
    };
    return { query, calls };
  }

  test('adds an equality on client_id when a client is given', () => {
    const { query, calls } = recorder();
    applyInvoiceClientFilter(query, VALID_ID);
    expect(calls).toEqual([['client_id', VALID_ID]]);
  });

  test('leaves the query untouched without a client', () => {
    const { query, calls } = recorder();
    expect(applyInvoiceClientFilter(query, undefined)).toBe(query);
    expect(calls).toEqual([]);
  });
});

describe('filterClientOptions', () => {
  const clients = [
    { name: 'Acme Studio', email: 'hola@acme.io', company: 'Acme SA' },
    { name: 'Norte Labs', email: 'info@norte.dev', company: null },
    { name: 'Acme Studio', email: 'otro@acme.io', company: null },
  ];

  test('returns every client for an empty term', () => {
    expect(filterClientOptions(clients, '  ')).toHaveLength(3);
  });

  test('matches name, email and company case-insensitively', () => {
    expect(filterClientOptions(clients, 'ACME')).toEqual([clients[0], clients[2]]);
    expect(filterClientOptions(clients, 'norte.dev')).toEqual([clients[1]]);
    expect(filterClientOptions(clients, 'acme sa')).toEqual([clients[0]]);
  });

  test('keeps same-name clients distinguishable by email', () => {
    expect(filterClientOptions(clients, 'otro@')).toEqual([clients[2]]);
  });

  test('returns nothing when no field matches', () => {
    expect(filterClientOptions(clients, 'zzz')).toEqual([]);
  });
});
