import {
  OpenAPIRegistry,
  OpenApiGeneratorV3,
  extendZodWithOpenApi,
} from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';

extendZodWithOpenApi(z);

export const registry = new OpenAPIRegistry();

registry.registerComponent('securitySchemes', 'cookieAuth', {
  type: 'apiKey',
  in: 'cookie',
  name: 'sb-auth-token',
  description:
    'Supabase SSR session cookie set automatically after logging in via the SoloQ web app or QA practice entry.',
});

registry.registerComponent('securitySchemes', 'bearerAuth', {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
  description:
    'Supabase Auth access token passed via Authorization: Bearer <access_token> for API clients and automated tests.',
});

export function generateOpenAPIDocument() {
  const generator = new OpenApiGeneratorV3(registry.definitions);

  return generator.generateDocument({
    openapi: '3.0.3',
    info: {
      title: 'SoloQ API',
      version: '1.1.0',
      description: `
## Custom API Endpoints

OpenAPI 3.0.3 contract for SoloQ (Invoicing platform for LATAM freelancers).

## Authentication Methods

1. **Cookie Auth (Browser / SSR)**: Sign in via \`/login\` (or staging QA practice entry) so the browser or cookie jar carries the Supabase SSR session cookie.
2. **Bearer Token (API / KATA)**: Obtain a Supabase Auth JWT and send \`Authorization: Bearer <access_token>\`.

## Canonical Spec URLs

- \`/api/openapi.json\` (canonical)
- \`/api/openapi\` (legacy alias)
      `.trim(),
      contact: {
        name: 'UPEX Development Team',
        url: 'https://github.com/upex-galaxy/upex-soloq',
      },
    },
    servers: [
      {
        url: '/api',
        description: 'Current origin (recommended for Try It and Preview)',
      },
      {
        url: 'https://staging-upexsoloq.vercel.app/api',
        description: 'Staging server',
      },
      {
        url: 'http://localhost:3000/api',
        description: 'Local development server',
      },
    ],
    tags: [
      {
        name: 'Clients',
        description: 'Client management and invoice history endpoints',
      },
      {
        name: 'Invoices',
        description: 'Invoice lifecycle, numbering, PDF, sending and payment endpoints',
      },
      {
        name: 'Auth',
        description: 'Public authentication helper endpoints',
      },
    ],
  });
}

export { z };
