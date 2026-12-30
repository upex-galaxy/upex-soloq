import { NextResponse } from 'next/server';
import { createProCheckout, type CheckoutResponse } from '@/features/billing';

export async function POST(request: Request): Promise<NextResponse<CheckoutResponse>> {
  const result = await createProCheckout({ request });
  return NextResponse.json(result.body, { status: result.status });
}
