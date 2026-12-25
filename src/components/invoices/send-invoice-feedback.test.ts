import { describe, expect, test } from 'bun:test';

import { sendInvoiceWithFeedback } from './send-invoice-feedback';

function makeFeedback() {
  const calls: string[] = [];
  return {
    calls,
    feedback: {
      success: (m: string) => calls.push(`success:${m}`),
      error: (m: string) => calls.push(`error:${m}`),
    },
  };
}

describe('sendInvoiceWithFeedback', () => {
  test('shows the success toast once and returns true', async () => {
    const { calls, feedback } = makeFeedback();
    const ok = await sendInvoiceWithFeedback(() => Promise.resolve({}), feedback);
    expect(ok).toBe(true);
    expect(calls).toEqual(['success:Factura enviada correctamente']);
  });

  test('shows the server message for a plain-object rejection', async () => {
    const { calls, feedback } = makeFeedback();
    const ok = await sendInvoiceWithFeedback(
      () => Promise.reject({ message: 'Cliente sin email', status: 400 }),
      feedback
    );
    expect(ok).toBe(false);
    expect(calls).toEqual(['error:Cliente sin email']);
  });

  test('shows the message of an Error rejection', async () => {
    const { calls, feedback } = makeFeedback();
    await sendInvoiceWithFeedback(() => Promise.reject(new Error('boom')), feedback);
    expect(calls).toEqual(['error:boom']);
  });

  test('falls back to the default error message', async () => {
    const { calls, feedback } = makeFeedback();
    await sendInvoiceWithFeedback(() => Promise.reject({}), feedback);
    expect(calls).toEqual(['error:Error al enviar la factura']);
  });
});
