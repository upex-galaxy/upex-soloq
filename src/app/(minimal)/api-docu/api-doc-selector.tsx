'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Database, Server, BookOpen } from 'lucide-react';

interface ApiDocSelectorProps {
  currentApi: string;
}

export function ApiDocSelector({ currentApi }: ApiDocSelectorProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const handleApiChange = (api: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('api', api);
    router.push(`/api-docu?${params.toString()}`);
  };

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur">
      <div className="mx-auto max-w-7xl px-4 py-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-lg font-semibold tracking-tight text-foreground">API de SoloQ</h1>
            <Link
              href="/qa"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-border px-3 text-sm font-medium text-muted-foreground whitespace-nowrap transition-colors hover:bg-muted hover:text-foreground"
            >
              <BookOpen className="hidden h-4 w-4 sm:inline-block" aria-hidden="true" />
              Guía QA
            </Link>
          </div>

          <div
            className="grid grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center"
            role="group"
            aria-label="Seleccionar especificación de API"
          >
            <button
              type="button"
              onClick={() => handleApiChange('nextjs')}
              aria-label="Documentación de Next.js API"
              aria-pressed={currentApi === 'nextjs'}
              data-testid="api-selector-nextjs"
              className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                currentApi === 'nextjs'
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'bg-muted text-foreground hover:bg-muted/80'
              }`}
            >
              <Server className="hidden h-4 w-4 sm:inline-block" aria-hidden="true" />
              Next.js
            </button>

            <button
              type="button"
              onClick={() => handleApiChange('supabase')}
              aria-label="Documentación de Supabase REST"
              aria-pressed={currentApi === 'supabase'}
              data-testid="api-selector-supabase"
              className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                currentApi === 'supabase'
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'bg-muted text-foreground hover:bg-muted/80'
              }`}
            >
              <Database className="hidden h-4 w-4 sm:inline-block" aria-hidden="true" />
              Supabase
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
