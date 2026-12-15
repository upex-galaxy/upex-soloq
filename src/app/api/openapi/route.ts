import { NextResponse } from 'next/server';
import {
  buildOpenApiDocument,
  getOpenApiHeaders,
  getOpenApiPreflightHeaders,
} from '@/features/api-contract';

export async function GET() {
  try {
    const document = buildOpenApiDocument();
    return NextResponse.json(document, {
      headers: getOpenApiHeaders(),
    });
  } catch (error) {
    console.error('[OpenAPI] Failed to generate document:', error);
    return NextResponse.json(
      { error: 'Failed to generate OpenAPI specification' },
      { status: 500 }
    );
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: getOpenApiPreflightHeaders(),
  });
}
