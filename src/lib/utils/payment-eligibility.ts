export const PAYABLE_INVOICE_STATUSES = ['sent', 'overdue'] as const;

export function getPaymentRejection(status: string | null | undefined): string | null {
  if (status === 'sent' || status === 'overdue') {
    return null;
  }
  if (status === 'paid') {
    return 'Esta factura ya está pagada';
  }
  return 'Solo se pueden pagar facturas enviadas o vencidas';
}
