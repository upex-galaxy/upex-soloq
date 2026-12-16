import { createServerFromRequest } from '@/platform/supabase/server';
import {
  findActiveClientByEmail,
  insertClientRecord,
  queryClientsForUser,
  type ClientSortField,
  type ClientSortOrder,
} from '@/adapters/clients';
import { clientFormSchema } from '@/lib/validations/client';
import type { Client } from '@/lib/types';

export interface ListClientsResponse {
  clients: Client[];
  total: number;
  page: number;
  totalPages: number;
  error?: string;
}

export interface CreateClientResponse {
  data?: Client;
  error?: string;
  details?: unknown;
}

export interface ClientsFeatureResult<T> {
  status: number;
  body: T;
}

const VALID_SORT_FIELDS: ClientSortField[] = ['name', 'created_at', 'email'];

export async function listClients(input: {
  request: Request;
}): Promise<ClientsFeatureResult<ListClientsResponse>> {
  try {
    const supabase = await createServerFromRequest(input.request);
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        status: 401,
        body: { clients: [], total: 0, page: 1, totalPages: 0, error: 'No autorizado' },
      };
    }

    const { searchParams } = new URL(input.request.url);
    const search = searchParams.get('search')?.trim() || '';
    const rawSortBy = (searchParams.get('sortBy') as ClientSortField) || 'name';
    const sortOrder = (searchParams.get('sortOrder') as ClientSortOrder) || 'asc';
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') || '20', 10)));
    const offset = (page - 1) * limit;
    const sortField = VALID_SORT_FIELDS.includes(rawSortBy) ? rawSortBy : 'name';

    const { clients, total, error: queryError } = await queryClientsForUser({
      supabase,
      search,
      sortField,
      ascending: sortOrder === 'asc',
      offset,
      limit,
    });

    if (queryError) {
      console.error('Error fetching clients:', queryError);
      return {
        status: 500,
        body: { clients: [], total: 0, page: 1, totalPages: 0, error: 'Error al cargar clientes' },
      };
    }

    return {
      status: 200,
      body: {
        clients,
        total,
        page,
        totalPages: Math.ceil(total / limit),
      },
    };
  } catch (error) {
    console.error('Unexpected error in GET /api/clients:', error);
    return {
      status: 500,
      body: { clients: [], total: 0, page: 1, totalPages: 0, error: 'Error al cargar clientes' },
    };
  }
}

export async function createClientForUser(input: {
  request: Request;
}): Promise<ClientsFeatureResult<CreateClientResponse>> {
  try {
    const supabase = await createServerFromRequest(input.request);
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { status: 401, body: { error: 'No autorizado' } };
    }

    const body = await input.request.json();
    const validationResult = clientFormSchema.safeParse(body);

    if (!validationResult.success) {
      return {
        status: 400,
        body: {
          error: 'Datos inválidos',
          details: validationResult.error.flatten(),
        },
      };
    }

    const { name, email, company, phone, address, notes, tax_id } = validationResult.data;
    const normalizedEmail = email.toLowerCase();

    const existingClient = await findActiveClientByEmail({
      supabase,
      userId: user.id,
      normalizedEmail,
    });

    if (existingClient) {
      return {
        status: 409,
        body: { error: 'Ya existe un cliente con este email' },
      };
    }

    const { client, error: insertError } = await insertClientRecord({
      supabase,
      userId: user.id,
      name,
      normalizedEmail,
      company: company || null,
      phone: phone || null,
      address: address || null,
      notes: notes || null,
      taxId: tax_id || null,
    });

    if (insertError || !client) {
      console.error('Error inserting client:', insertError);
      return {
        status: 500,
        body: { error: 'Error al guardar el cliente. Intenta de nuevo.' },
      };
    }

    return { status: 201, body: { data: client } };
  } catch (error) {
    console.error('Unexpected error in POST /api/clients:', error);
    return {
      status: 500,
      body: { error: 'Error al guardar el cliente. Intenta de nuevo.' },
    };
  }
}

export * from './email-check';
