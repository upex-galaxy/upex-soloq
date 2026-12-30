import { NextResponse } from 'next/server';
import { createBillingPortal, type PortalResponse } from '@/features/billing';

export async function POST(request: Request): Promise<NextResponse<PortalResponse>> {
  const result = await createBillingPortal({ request });
  return NextResponse.json(result.body, { status: result.status });
}
