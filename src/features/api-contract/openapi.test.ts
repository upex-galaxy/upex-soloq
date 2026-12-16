import { describe, expect, it } from 'bun:test';
import { buildOpenApiDocument } from './index';

describe('OpenAPI contract', () => {
  it('generates OpenAPI 3.0.3 with 14 paths and 20 business/auth operations', () => {
    const doc = buildOpenApiDocument();
    expect(doc.openapi).toBe('3.0.3');

    const paths = doc.paths ?? {};
    const pathKeys = Object.keys(paths).sort();
    expect(pathKeys).toEqual([
      '/auth/forgot-password',
      '/clients',
      '/clients/check-email',
      '/clients/{id}',
      '/clients/{id}/invoices',
      '/invoices',
      '/invoices/check-number',
      '/invoices/dashboard',
      '/invoices/next-number',
      '/invoices/{id}',
      '/invoices/{id}/payments',
      '/invoices/{id}/pdf',
      '/invoices/{id}/revert-payment',
      '/invoices/{id}/send',
    ]);

    const methods = ['get', 'post', 'put', 'patch', 'delete'] as const;
    const operationIds = new Set<string>();
    let opCount = 0;

    for (const pathItem of Object.values(paths)) {
      if (!pathItem) continue;
      for (const method of methods) {
        const op = pathItem[method];
        if (!op) continue;
        opCount += 1;
        if (op.operationId) {
          expect(operationIds.has(op.operationId)).toBe(false);
          operationIds.add(op.operationId);
        }
      }
    }

    expect(opCount).toBe(20);
  });

  it('uses same-origin /api first and verified staging URL without stale hosts', () => {
    const doc = buildOpenApiDocument();
    const urls = (doc.servers ?? []).map(s => s.url);
    expect(urls[0]).toBe('/api');
    expect(urls).toContain('https://staging-upexsoloq.vercel.app/api');
    expect(urls.join(' ')).not.toContain('soloq-staging.vercel.app');
  });
});
