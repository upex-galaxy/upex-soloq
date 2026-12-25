interface SendInvoiceFeedback {
  success: (message: string) => void;
  error: (message: string) => void;
}

export async function sendInvoiceWithFeedback(
  send: () => Promise<unknown>,
  feedback: SendInvoiceFeedback
): Promise<boolean> {
  try {
    await send();
  } catch (error) {
    const message = error instanceof Error ? error.message : (error as { message?: string })?.message;
    feedback.error(message || 'Error al enviar la factura');
    return false;
  }
  feedback.success('Factura enviada correctamente');
  return true;
}

export function shouldCloseSendDialog(nextOpen: boolean, isPending: boolean): boolean {
  return nextOpen || !isPending;
}
