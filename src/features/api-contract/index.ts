import { generateOpenAPIDocument } from '@/lib/openapi';

export function buildOpenApiDocument() {
  return generateOpenAPIDocument();
}

export function getOpenApiHeaders(): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Cache-Control':
      process.env.NODE_ENV === 'production'
        ? 'public, max-age=300, s-maxage=300'
        : 'no-cache',
  };
}

export function getOpenApiPreflightHeaders(): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}
