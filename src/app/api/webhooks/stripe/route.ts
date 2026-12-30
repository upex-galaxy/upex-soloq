import { NextResponse } from 'next/server';
import { handleStripeWebhook, type WebhookResponse } from '@/features/billing';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<NextResponse<WebhookResponse>> {
  const result = await handleStripeWebhook({ request });
  return NextResponse.json(result.body, { status: result.status });
}
