'use client';

import { useQuery } from '@tanstack/react-query';
import type { Client } from '@/lib/types';
import { clientsQueryKeys, type ClientsListResponse } from './use-clients';

const PAGE_SIZE = 50;

async function fetchAllClients(): Promise<Client[]> {
  const clients: Client[] = [];
  let page = 1;
  let totalPages = 1;

  do {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(PAGE_SIZE),
      sortBy: 'name',
      sortOrder: 'asc',
    });
    const response = await fetch(`/api/clients?${params.toString()}`);
    if (!response.ok) throw new Error('Error al cargar clientes');
    const result: ClientsListResponse = await response.json();
    clients.push(...result.clients);
    totalPages = result.totalPages;
    page += 1;
  } while (page <= totalPages);

  return clients;
}

export function useAllClients() {
  return useQuery({
    queryKey: [...clientsQueryKeys.all, 'all-active'] as const,
    queryFn: fetchAllClients,
    staleTime: 60 * 1000,
  });
}
