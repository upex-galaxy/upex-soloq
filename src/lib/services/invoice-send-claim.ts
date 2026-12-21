interface ClaimResultRow {
  id: string;
}

interface ClaimQuery {
  eq: (column: string, value: string) => ClaimQuery;
  select: (columns: string) => ClaimQuery;
  maybeSingle: () => PromiseLike<{ data: ClaimResultRow | null; error: unknown }>;
}

export interface ClaimClient {
  from: (table: 'invoices') => {
    update: (values: Record<string, string | null>) => ClaimQuery;
  };
}

export type ClaimOutcome = 'claimed' | 'already_taken' | 'error';

export async function claimInvoiceForSend(
  client: ClaimClient,
  invoiceId: string,
  claimedAt: string
): Promise<ClaimOutcome> {
  const { data, error } = await client
    .from('invoices')
    .update({ status: 'sent', sent_at: claimedAt, updated_at: claimedAt })
    .eq('id', invoiceId)
    .eq('status', 'draft')
    .select('id')
    .maybeSingle();

  if (error) return 'error';
  return data ? 'claimed' : 'already_taken';
}

export async function releaseInvoiceClaim(
  client: ClaimClient,
  invoiceId: string,
  claimedAt: string
): Promise<boolean> {
  const { data, error } = await client
    .from('invoices')
    .update({ status: 'draft', sent_at: null, updated_at: new Date().toISOString() })
    .eq('id', invoiceId)
    .eq('status', 'sent')
    .eq('sent_at', claimedAt)
    .select('id')
    .maybeSingle();

  return !error && Boolean(data);
}

export function formatInvoiceTotalForEmail(total: number, currency: string | null): string {
  const code = (currency || 'USD').toUpperCase();
  const amount = total.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${amount} ${code}`;
}
