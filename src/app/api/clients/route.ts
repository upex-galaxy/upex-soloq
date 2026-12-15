import { NextRequest, NextResponse } from 'next/server';
import {
  listClients,
  createClientForUser,
  type ListClientsResponse,
  type CreateClientResponse,
} from '@/features/clients';

export async function GET(request: NextRequest): Promise<NextResponse<ListClientsResponse>> {
  const result = await listClients({ request });
  return NextResponse.json(result.body, { status: result.status });
}

export async function POST(request: Request): Promise<NextResponse<CreateClientResponse>> {
  const result = await createClientForUser({ request });
  return NextResponse.json(result.body, { status: result.status });
}
