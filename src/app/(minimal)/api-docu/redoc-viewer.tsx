'use client';

import { useEffect, useRef, useState } from 'react';
import { ExternalLink, RefreshCw, AlertCircle, Loader2, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface EndpointSummary {
  method: string;
  path: string;
  summary: string;
  tag: string;
  requiresAuth: boolean;
}

interface RedocViewerProps {
  specUrl: string;
  apiType: string;
  endpoints: EndpointSummary[];
}

const REDOC_PINNED_SRC = 'https://cdn.redoc.ly/redoc/v2.1.5/bundles/redoc.standalone.js';
const REDOC_TIMEOUT_MS = 6000;

const METHOD_BADGE_CLASSES: Record<string, string> = {
  GET: 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border-emerald-600/30',
  POST: 'bg-blue-600/15 text-blue-700 dark:text-blue-300 border-blue-600/30',
  PUT: 'bg-amber-600/15 text-amber-800 dark:text-amber-300 border-amber-600/30',
  DELETE: 'bg-red-600/15 text-red-700 dark:text-red-300 border-red-600/30',
  PATCH: 'bg-violet-600/15 text-violet-700 dark:text-violet-300 border-violet-600/30',
};

export function RedocViewer({ specUrl, apiType, endpoints }: RedocViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'fallback'>(
    apiType === 'nextjs' ? 'loading' : 'ready'
  );
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    if (apiType !== 'nextjs') {
      setStatus('ready');
      return;
    }

    let cancelled = false;
    setStatus('loading');

    const container = containerRef.current;
    if (container) {
      container.innerHTML = '';
    }

    const timeoutId = window.setTimeout(() => {
      if (!cancelled) {
        setStatus(current => (current === 'loading' ? 'fallback' : current));
      }
    }, REDOC_TIMEOUT_MS);

    const initRedoc = () => {
      if (cancelled || !containerRef.current || !window.Redoc) {
        return;
      }

      try {
        window.Redoc.init(
          specUrl,
          {
            theme: {
              colors: {
                primary: { main: '#2563eb' },
              },
              typography: {
                fontFamily: 'system-ui, -apple-system, sans-serif',
              },
            },
            hideDownloadButton: false,
            expandResponses: '200,201',
          },
          containerRef.current,
          (err?: unknown) => {
            if (cancelled) return;
            window.clearTimeout(timeoutId);
            if (err) {
              setStatus('fallback');
            } else {
              setStatus('ready');
            }
          }
        );
      } catch {
        window.clearTimeout(timeoutId);
        if (!cancelled) {
          setStatus('fallback');
        }
      }
    };

    if (window.Redoc) {
      initRedoc();
      return () => {
        cancelled = true;
        window.clearTimeout(timeoutId);
      };
    }

    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${REDOC_PINNED_SRC}"]`
    );

    if (existingScript) {
      existingScript.addEventListener('load', initRedoc);
      const onErr = () => {
        if (!cancelled) setStatus('fallback');
      };
      existingScript.addEventListener('error', onErr);
      return () => {
        cancelled = true;
        window.clearTimeout(timeoutId);
        existingScript.removeEventListener('load', initRedoc);
        existingScript.removeEventListener('error', onErr);
      };
    }

    const script = document.createElement('script');
    script.src = REDOC_PINNED_SRC;
    script.async = true;
    script.onload = initRedoc;
    script.onerror = () => {
      window.clearTimeout(timeoutId);
      if (!cancelled) {
        setStatus('fallback');
      }
    };

    document.body.appendChild(script);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [specUrl, apiType, retryTick]);

  if (apiType === 'supabase') {
    return (
      <section className="mx-auto max-w-5xl px-4 py-8 space-y-6" data-testid="supabase-api-info">
        <div className="rounded-xl border border-border bg-card p-6 space-y-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-foreground">
                Supabase REST (PostgREST) — acceso sanitizado
              </h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Por seguridad, SoloQ no incrusta claves de proyecto en la URL del visor. Para
                inspeccionar tablas autorizadas por RLS con PostgREST, envía los encabezados{' '}
                <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
                  apikey: &lt;NEXT_PUBLIC_SUPABASE_ANON_KEY&gt;
                </code>{' '}
                y{' '}
                <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
                  Authorization: Bearer &lt;JWT&gt;
                </code>
                .
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3 pt-2">
            <Button asChild variant="outline" className="min-h-11 whitespace-nowrap">
              <a href="/api/openapi.json" target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-4 w-4" />
                Abrir OpenAPI JSON de Next.js
              </a>
            </Button>
          </div>
        </div>
      </section>
    );
  }

  const grouped = endpoints.reduce<Record<string, EndpointSummary[]>>((acc, ep) => {
    if (!acc[ep.tag]) {
      acc[ep.tag] = [];
    }
    acc[ep.tag].push(ep);
    return acc;
  }, {});

  return (
    <div className="w-full">
      <div className="border-b border-border bg-card/60">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            Especificación OpenAPI 3.0.3 ·{' '}
            <span className="font-medium text-foreground">{endpoints.length} operaciones</span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/api/openapi.json"
              target="_blank"
              rel="noopener noreferrer"
              data-testid="api-docu-json-link"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-sm font-medium text-foreground whitespace-nowrap transition-colors hover:bg-muted"
            >
              <ExternalLink className="h-4 w-4" />
              /api/openapi.json
            </a>
            {status === 'fallback' && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRetryTick(v => v + 1)}
                className="min-h-10 whitespace-nowrap"
              >
                <RefreshCw className="h-4 w-4" />
                Reintentar visor
              </Button>
            )}
          </div>
        </div>
      </div>

      {status === 'loading' && (
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-6 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          Cargando visor interactivo de OpenAPI...
        </div>
      )}

      <div
        ref={containerRef}
        className={status === 'ready' ? 'min-h-[60vh] bg-white' : 'hidden'}
      />

      {status !== 'ready' && (
        <section
          className="mx-auto max-w-7xl px-4 py-6 space-y-6"
          data-testid="api-viewer-fallback"
        >
          {status === 'fallback' && (
            <div className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-foreground">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
              <div>
                <p className="font-medium">
                  El visor externo tardó en responder; mostramos la referencia directa del contrato.
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Puedes descargar el JSON completo en <code>/api/openapi.json</code> o reintentar
                  el visor arriba.
                </p>
              </div>
            </div>
          )}

          {Object.entries(grouped).map(([tag, items]) => (
            <div key={tag} className="space-y-3">
              <h2 className="text-base font-semibold text-foreground">{tag}</h2>
              <div className="divide-y divide-border rounded-xl border border-border bg-card">
                {items.map(ep => (
                  <div
                    key={`${ep.method}-${ep.path}`}
                    className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                      <span
                        className={`inline-flex w-16 shrink-0 items-center justify-center rounded border px-2 py-0.5 font-mono text-xs font-semibold ${
                          METHOD_BADGE_CLASSES[ep.method] || 'bg-muted text-foreground'
                        }`}
                      >
                        {ep.method}
                      </span>
                      <code className="break-all font-mono text-sm font-medium text-foreground">
                        /api{ep.path}
                      </code>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                      <span>{ep.summary}</span>
                      {ep.requiresAuth && (
                        <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground">
                          Auth
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

declare global {
  interface Window {
    Redoc?: {
      init: (
        specUrl: string,
        options: Record<string, unknown>,
        element: HTMLElement,
        callback?: (err?: unknown) => void
      ) => void;
    };
  }
}
