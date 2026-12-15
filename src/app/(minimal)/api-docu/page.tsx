import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { buildOpenApiDocument } from '@/features/api-contract';
import { RedocViewer, type EndpointSummary } from './redoc-viewer';
import { ApiDocSelector } from './api-doc-selector';
import { AuthInfoPanel } from './auth-info-panel';

function isAllowedEnvironment(): boolean {
  const vercelEnv = process.env.VERCEL_ENV;

  if (vercelEnv) {
    return vercelEnv !== 'production';
  }

  return process.env.NODE_ENV === 'development';
}

function extractEndpoints(): EndpointSummary[] {
  const doc = buildOpenApiDocument();
  const paths = doc.paths ?? {};
  const list: EndpointSummary[] = [];
  const methods = ['get', 'post', 'put', 'patch', 'delete'] as const;

  for (const [path, pathItem] of Object.entries(paths)) {
    if (!pathItem) continue;
    for (const method of methods) {
      const op = pathItem[method];
      if (!op) continue;
      list.push({
        method: method.toUpperCase(),
        path,
        summary: op.summary || path,
        tag: op.tags?.[0] || 'General',
        requiresAuth: Boolean(op.security && op.security.length > 0),
      });
    }
  }

  return list;
}

interface PageProps {
  searchParams: Promise<{ api?: string }>;
}

export default async function ApiDocuPage({ searchParams }: PageProps) {
  if (!isAllowedEnvironment()) {
    notFound();
  }

  const params = await searchParams;
  const apiType = params.api === 'supabase' ? 'supabase' : 'nextjs';
  const endpoints = extractEndpoints();

  return (
    <div className="min-h-screen bg-background">
      <Suspense fallback={null}>
        <ApiDocSelector currentApi={apiType} />
      </Suspense>
      <AuthInfoPanel apiType={apiType} />
      <RedocViewer specUrl="/api/openapi.json" apiType={apiType} endpoints={endpoints} />
    </div>
  );
}
