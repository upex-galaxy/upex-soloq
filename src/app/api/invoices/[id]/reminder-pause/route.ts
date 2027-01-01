import { NextResponse } from 'next/server';
import { pauseInvoiceReminders, resumeInvoiceReminders } from '@/features/reminders';
import type { PauseResponse } from '@/lib/invoice-reminder-pause';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, context: RouteContext): Promise<NextResponse<PauseResponse>> {
  const { id } = await context.params;
  const result = await pauseInvoiceReminders({ request, invoiceId: id });
  return NextResponse.json(result.body, { status: result.status });
}

export async function DELETE(request: Request, context: RouteContext): Promise<NextResponse<PauseResponse>> {
  const { id } = await context.params;
  const result = await resumeInvoiceReminders({ request, invoiceId: id });
  return NextResponse.json(result.body, { status: result.status });
}
