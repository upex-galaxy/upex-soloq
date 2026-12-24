'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, ChevronsUpDown, Search, UserX } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { Client } from '@/lib/types';
import { filterClientOptions } from '@/lib/validations/invoice-client-filter';

interface ClientFilterProps {
  value?: string;
  clients: Client[];
  isLoading: boolean;
  isError: boolean;
  onSelect: (clientId: string) => void;
  onClear: () => void;
  onRetry: () => void;
}

export function ClientFilter({
  value,
  clients,
  isLoading,
  isError,
  onSelect,
  onClear,
  onRetry,
}: ClientFilterProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selected = value ? clients.find(client => client.id === value) : undefined;
  const filteredClients = filterClientOptions(clients, search);
  const hasNoClients = !isLoading && !isError && clients.length === 0;
  const hasNoResults = clients.length > 0 && filteredClients.length === 0;

  const triggerLabel = (() => {
    if (selected) return `${selected.name} (${selected.email})`;
    if (value) {
      if (isLoading) return 'Cargando clientes...';
      if (isError) return 'Cliente seleccionado';
      return 'Cliente no disponible';
    }
    return 'Todos los clientes';
  })();

  const handleSelect = (clientId: string) => {
    setIsOpen(false);
    setSearch('');
    onSelect(clientId);
  };

  return (
    <div className="space-y-2" data-testid="client-filter">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="space-y-1 sm:w-80">
          <label htmlFor="invoice-client-filter" className="text-sm font-medium">
            Cliente
          </label>
          <div ref={containerRef} className="relative">
            <Button
              id="invoice-client-filter"
              type="button"
              variant="outline"
              role="combobox"
              aria-expanded={isOpen}
              aria-haspopup="listbox"
              className={cn('w-full justify-between font-normal', !selected && 'text-muted-foreground')}
              onClick={() => setIsOpen(open => !open)}
              data-testid="client-filter-trigger"
            >
              <span className="truncate">{triggerLabel}</span>
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>

            {isOpen && (
              <div
                className="absolute z-50 mt-1 w-full rounded-md border bg-popover p-0 shadow-md"
                role="listbox"
                data-testid="client-filter-dropdown"
              >
                <div className="flex items-center border-b px-3">
                  <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
                  <Input
                    placeholder="Buscar por nombre, email o empresa..."
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    className="h-10 border-0 focus-visible:ring-0 focus-visible:ring-offset-0"
                    autoFocus
                    data-testid="client-filter-search-input"
                  />
                </div>

                <div className="max-h-60 overflow-y-auto p-1">
                  {isLoading && (
                    <div className="py-4 text-center text-sm text-muted-foreground" data-testid="client-filter-loading">
                      Cargando clientes...
                    </div>
                  )}

                  {isError && (
                    <div
                      className="flex flex-col items-center justify-center gap-2 py-4 text-center"
                      data-testid="client-filter-error"
                    >
                      <p className="text-sm text-muted-foreground">No se pudieron cargar los clientes</p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={onRetry}
                        data-testid="client-filter-retry"
                      >
                        Reintentar
                      </Button>
                    </div>
                  )}

                  {hasNoClients && (
                    <div
                      className="flex flex-col items-center justify-center py-6 text-center"
                      data-testid="client-filter-no-clients"
                    >
                      <UserX className="h-8 w-8 text-muted-foreground/50 mb-2" />
                      <p className="text-sm text-muted-foreground">No tienes clientes aún</p>
                    </div>
                  )}

                  {hasNoResults && (
                    <div
                      className="py-4 text-center text-sm text-muted-foreground"
                      data-testid="client-filter-no-results"
                    >
                      No se encontraron clientes
                    </div>
                  )}

                  {filteredClients.map(client => (
                    <button
                      key={client.id}
                      type="button"
                      className={cn(
                        'relative flex w-full cursor-pointer select-none items-center rounded-sm py-2 px-2 text-sm outline-none',
                        'hover:bg-accent hover:text-accent-foreground',
                        value === client.id && 'bg-accent'
                      )}
                      onClick={() => handleSelect(client.id)}
                      data-testid={`client-filter-option-${client.id}`}
                    >
                      <Check
                        className={cn('mr-2 h-4 w-4', value === client.id ? 'opacity-100' : 'opacity-0')}
                      />
                      <div className="flex flex-col items-start">
                        <span className="font-medium">{client.name}</span>
                        <span className="text-xs text-muted-foreground">{client.email}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {value && (
          <Button type="button" variant="outline" onClick={onClear} data-testid="client-filter-clear-button">
            Limpiar cliente
          </Button>
        )}
      </div>
    </div>
  );
}
