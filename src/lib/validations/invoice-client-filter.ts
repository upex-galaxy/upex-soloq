import { z } from 'zod';
import type { Client } from '@/lib/types';

const clientIdSchema = z.string().uuid();

export function parseInvoiceClientId(
  raw: string | null | undefined
): { success: true; data: string | undefined } | { success: false } {
  if (!raw) return { success: true, data: undefined };
  const result = clientIdSchema.safeParse(raw);
  if (!result.success) return { success: false };
  return { success: true, data: result.data };
}

export function sanitizeInvoiceClientId(raw: string | null | undefined): string | undefined {
  const parsed = parseInvoiceClientId(raw);
  return parsed.success ? parsed.data : undefined;
}

interface ClientFilterable<Q> {
  eq: (column: string, value: string) => Q;
}

export function applyInvoiceClientFilter<Q extends ClientFilterable<Q>>(
  query: Q,
  clientId: string | undefined
): Q {
  return clientId ? query.eq('client_id', clientId) : query;
}

export function filterClientOptions<C extends Pick<Client, 'name' | 'email' | 'company'>>(
  clients: C[],
  term: string
): C[] {
  const needle = term.trim().toLowerCase();
  if (!needle) return clients;
  return clients.filter(
    client =>
      client.name.toLowerCase().includes(needle) ||
      client.email.toLowerCase().includes(needle) ||
      (client.company?.toLowerCase().includes(needle) ?? false)
  );
}
