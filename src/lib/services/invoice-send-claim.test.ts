import { describe, expect, it } from 'bun:test';
import {
  claimInvoiceForSend,
  formatInvoiceTotalForEmail,
  releaseInvoiceClaim,
  type ClaimClient,
} from './invoice-send-claim';

interface Row {
  id: string;
  status: string;
  sent_at: string | null;
}

function fakeClient(rows: Row[], failWith?: unknown): { client: ClaimClient; calls: number } {
  const state = { calls: 0 };
  const client: ClaimClient = {
    from: () => ({
      update: (values) => {
        const filters: Record<string, string> = {};
        const query = {
          eq: (column: string, value: string) => {
            filters[column] = value;
            return query;
          },
          select: () => query,
          maybeSingle: async () => {
            state.calls += 1;
            if (failWith) return { data: null, error: failWith };
            const match = rows.find((row) =>
              Object.entries(filters).every(([k, v]) => String(row[k as keyof Row]) === v)
            );
            if (!match) return { data: null, error: null };
            match.status = String(values.status);
            match.sent_at = values.sent_at;
            return { data: { id: match.id }, error: null };
          },
        };
        return query;
      },
    }),
  };
  return {
    client,
    get calls() {
      return state.calls;
    },
  };
}

describe('claimInvoiceForSend', () => {
  it('claims a draft and marks it sent', async () => {
    const rows: Row[] = [{ id: 'a', status: 'draft', sent_at: null }];
    const { client } = fakeClient(rows);
    expect(await claimInvoiceForSend(client, 'a', 't1')).toBe('claimed');
    expect(rows[0]).toEqual({ id: 'a', status: 'sent', sent_at: 't1' });
  });

  it('lets only one of two concurrent requests claim the draft', async () => {
    const rows: Row[] = [{ id: 'a', status: 'draft', sent_at: null }];
    const { client } = fakeClient(rows);
    const first = await claimInvoiceForSend(client, 'a', 't1');
    const second = await claimInvoiceForSend(client, 'a', 't2');
    expect([first, second]).toEqual(['claimed', 'already_taken']);
  });

  it('reports a database error instead of claiming', async () => {
    const { client } = fakeClient([], { message: 'boom' });
    expect(await claimInvoiceForSend(client, 'a', 't1')).toBe('error');
  });
});

describe('releaseInvoiceClaim', () => {
  it('returns the invoice to draft when the claim is still ours', async () => {
    const rows: Row[] = [{ id: 'a', status: 'sent', sent_at: 't1' }];
    const { client } = fakeClient(rows);
    expect(await releaseInvoiceClaim(client, 'a', 't1')).toBe(true);
    expect(rows[0].status).toBe('draft');
    expect(rows[0].sent_at).toBeNull();
  });

  it('does not touch an invoice claimed by someone else', async () => {
    const rows: Row[] = [{ id: 'a', status: 'sent', sent_at: 't2' }];
    const { client } = fakeClient(rows);
    expect(await releaseInvoiceClaim(client, 'a', 't1')).toBe(false);
    expect(rows[0].status).toBe('sent');
  });

  it('reports failure when the database errors', async () => {
    const { client } = fakeClient([], { message: 'boom' });
    expect(await releaseInvoiceClaim(client, 'a', 't1')).toBe(false);
  });
});

describe('formatInvoiceTotalForEmail', () => {
  it('uses the invoice currency code, not a dollar sign', () => {
    expect(formatInvoiceTotalForEmail(1234.5, 'EUR')).toBe('1,234.50 EUR');
    expect(formatInvoiceTotalForEmail(99, 'mxn')).toBe('99.00 MXN');
  });

  it('falls back to USD when the currency is missing', () => {
    expect(formatInvoiceTotalForEmail(10, null)).toBe('10.00 USD');
  });
});
