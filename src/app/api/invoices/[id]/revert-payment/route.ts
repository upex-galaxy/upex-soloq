import { NextResponse } from 'next/server';
import { createServerFromRequest } from '@/lib/supabase/server';
import { resolveClientToday, revertedInvoiceStatus } from '@/lib/utils/overdue';

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * POST /api/invoices/[id]/revert-payment - Revert a paid invoice back to sent/overdue
 *
 * Soft deletes the payment record and reverts invoice status.
 * If due_date < the client's calendar day (body `today`, UTC fallback), status
 * becomes 'overdue'; otherwise 'sent'.
 * Only paid invoices can be reverted.
 */
export async function POST(request: Request, context: RouteContext) {
  try {
    const { id: invoiceId } = await context.params;
    const supabase = await createServerFromRequest(request);

    // Verify authentication
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(invoiceId)) {
      return NextResponse.json({ error: 'ID de factura inválido' }, { status: 400 });
    }

    // Fetch invoice (RLS scopes to user)
    const { data: invoice, error: invoiceError } = await supabase
      .from('invoices')
      .select('id, status, due_date')
      .eq('id', invoiceId)
      .is('deleted_at', null)
      .single();

    if (invoiceError || !invoice) {
      return NextResponse.json({ error: 'Factura no encontrada' }, { status: 404 });
    }

    // Only paid invoices can be reverted
    if (invoice.status !== 'paid') {
      return NextResponse.json(
        { error: 'Solo se pueden revertir facturas pagadas' },
        { status: 400 }
      );
    }

    // Soft delete payment records for this invoice
    const { error: paymentError } = await supabase
      .from('payments')
      .update({ deleted_at: new Date().toISOString() })
      .eq('invoice_id', invoiceId)
      .is('deleted_at', null);

    if (paymentError) {
      console.error('Error soft-deleting payments:', paymentError);
      return NextResponse.json(
        { error: 'Error al revertir el pago' },
        { status: 500 }
      );
    }

    // Determine new status: sent or overdue based on due_date
    const body = await request.json().catch(() => null);
    const today = resolveClientToday(body?.today);
    const newStatus = revertedInvoiceStatus(invoice.due_date, today);

    // Update invoice status and clear paid_at (SQ-174)
    const now = new Date().toISOString();
    const { error: updateError } = await supabase
      .from('invoices')
      .update({
        status: newStatus,
        paid_at: null,
        updated_at: now,
      })
      .eq('id', invoiceId);

    if (updateError) {
      console.error('Error reverting invoice status:', updateError);
      return NextResponse.json(
        { error: 'Error al actualizar el estado de la factura' },
        { status: 500 }
      );
    }

    // Emit reverse event for audit/timeline history (SQ-174)
    // The invoice_event_type enum does not currently include a 'reverted' or
    // 'unpaid' value, so we emit an 'updated' event and flag the intent via
    // metadata so the timeline can render a payment-reversal entry.
    const { error: eventError } = await supabase.from('invoice_events').insert({
      invoice_id: invoiceId,
      event_type: 'updated',
      metadata: {
        action: 'payment_reverted',
        reverted_at: now,
        reverted_by: user.id,
        previous_status: 'paid',
        new_status: newStatus,
      },
    });

    if (eventError) {
      // Log but don't fail - event tracking is secondary to the revert itself
      console.error('Error creating invoice event (payment_reverted):', eventError);
    }

    return NextResponse.json({
      data: { invoiceId, newStatus },
      message: 'Pago revertido exitosamente',
    });
  } catch (error) {
    console.error('Unexpected error in POST /api/invoices/[id]/revert-payment:', error);
    return NextResponse.json(
      { error: 'Error al revertir el pago' },
      { status: 500 }
    );
  }
}
