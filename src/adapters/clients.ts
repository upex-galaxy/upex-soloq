import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';
import type { Client } from '@/lib/types';

export type ClientSortField = 'name' | 'created_at' | 'email';
export type ClientSortOrder = 'asc' | 'desc';

export interface QueryClientsInput {
  supabase: SupabaseClient<Database>;
  search: string;
  sortField: ClientSortField;
  ascending: boolean;
  offset: number;
  limit: number;
}

export interface QueryClientsResult {
  clients: Client[];
  total: number;
  error: unknown;
}

export interface InsertClientInput {
  supabase: SupabaseClient<Database>;
  userId: string;
  name: string;
  normalizedEmail: string;
  company: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  taxId: string | null;
}

export async function queryClientsForUser(input: QueryClientsInput): Promise<QueryClientsResult> {
  let query = input.supabase
    .from('clients')
    .select('*', { count: 'exact' })
    .is('deleted_at', null);

  if (input.search) {
    const searchTerm = `%${input.search}%`;
    query = query.or(
      `name.ilike.${searchTerm},email.ilike.${searchTerm},company.ilike.${searchTerm}`
    );
  }

  query = query
    .order(input.sortField, { ascending: input.ascending })
    .range(input.offset, input.offset + input.limit - 1);

  const { data, count, error } = await query;

  return {
    clients: (data ?? []) as Client[],
    total: count ?? 0,
    error,
  };
}

export async function findActiveClientByEmail(input: {
  supabase: SupabaseClient<Database>;
  userId: string;
  normalizedEmail: string;
}): Promise<{ id: string } | null> {
  const { data } = await input.supabase
    .from('clients')
    .select('id')
    .eq('user_id', input.userId)
    .ilike('email', input.normalizedEmail)
    .is('deleted_at', null)
    .single();

  return data;
}

export async function insertClientRecord(input: InsertClientInput): Promise<{
  client: Client | null;
  error: unknown;
}> {
  const { data, error } = await input.supabase
    .from('clients')
    .insert({
      user_id: input.userId,
      name: input.name,
      email: input.normalizedEmail,
      company: input.company,
      phone: input.phone,
      address: input.address,
      notes: input.notes,
      tax_id: input.taxId,
    })
    .select()
    .single();

  return {
    client: (data ?? null) as Client | null,
    error,
  };
}
