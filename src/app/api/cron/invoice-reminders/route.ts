import { NextResponse } from 'next/server';
import { renderToBuffer } from '@react-pdf/renderer';
import { runReminderJob } from '@/features/reminders';
import { InvoiceDocument } from '@/app/(app)/invoices/[id]/components/invoice-document';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

async function handle(request: Request): Promise<NextResponse> {
  const result = await runReminderJob({
    request,
    renderPdf: (invoice) => renderToBuffer(InvoiceDocument({ data: invoice })),
  });
  return NextResponse.json(result.body, { status: result.status });
}

export const GET = handle;
export const POST = handle;
