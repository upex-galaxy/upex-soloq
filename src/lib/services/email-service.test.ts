import { beforeEach, describe, expect, it, mock } from 'bun:test';

const sent: Record<string, unknown>[] = [];
let failWith: 'api' | 'throw' | null = null;

void mock.module('resend', () => ({
  Resend: class {
    emails = {
      send: async (payload: Record<string, unknown>) => {
        if (failWith === 'throw') throw new Error('socket closed');
        if (failWith === 'api') return { data: null, error: { message: 'rejected' } };
        sent.push(payload);
        return { data: { id: 'msg_1' }, error: null };
      },
    };
  },
}));

const { sendInvoiceEmail, sendReminderEmail } = await import('./email-service');

describe('sendInvoiceEmail', () => {
  beforeEach(() => {
    sent.length = 0;
    process.env.RESEND_API_KEY = 'test-key';
  });

  it('sends to the client only, with no cc or bcc', async () => {
    const result = await sendInvoiceEmail({
      to: 'client@example.com',
      invoiceNumber: 'INV-1',
      clientName: 'Client',
      total: '10.00 EUR',
      dueDate: '1 de enero de 2027',
      pdfBuffer: Buffer.from('pdf'),
      businessName: 'Biz',
    });

    expect(result.success).toBe(true);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toEqual(['client@example.com']);
    expect(sent[0].cc).toBeUndefined();
    expect(sent[0].bcc).toBeUndefined();
    expect(String(sent[0].html)).toContain('10.00 EUR');
  });
});

describe('sendReminderEmail', () => {
  const params = {
    to: 'abc@client.test',
    replyTo: 'hola@valentina.dev',
    invoiceNumber: 'INV-2027-0042',
    clientName: 'ABC Corporation',
    total: '1,500.00 USD',
    dueDate: '15 de enero de 2027',
    pdfBuffer: Buffer.from('pdf'),
    businessName: 'Valentina Dev Studio',
    paymentMethods: [{ type: 'bank_transfer' as const, label: 'Transferencia', value: 'ES00 1234' }],
  };

  beforeEach(() => {
    sent.length = 0;
    failWith = null;
    process.env.RESEND_API_KEY = 'test-key';
  });

  it('sends a polite Spanish reminder with the details, the PDF and the reply address', async () => {
    const result = await sendReminderEmail(params);

    expect(result).toEqual({ status: 'sent', messageId: 'msg_1' });
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toEqual(['abc@client.test']);
    expect(sent[0].replyTo).toBe('hola@valentina.dev');
    expect(String(sent[0].subject)).toContain('INV-2027-0042');
    const html = String(sent[0].html);
    for (const text of ['ABC Corporation', 'INV-2027-0042', '1,500.00 USD', '15 de enero de 2027', 'Valentina Dev Studio', 'ES00 1234']) {
      expect(html).toContain(text);
      expect(String(sent[0].text)).toContain(text);
    }
    expect(html).toContain('recordarte amablemente');
    expect(html.toLowerCase()).not.toMatch(/multa|penalidad|recargo|interes|legal/);
    expect(sent[0].attachments).toEqual([
      { filename: 'Invoice-INV-2027-0042.pdf', content: params.pdfBuffer, contentType: 'application/pdf' },
    ]);
  });

  it('escapes user controlled values in the HTML', async () => {
    await sendReminderEmail({ ...params, clientName: '<script>x</script>', businessName: 'A & B' });
    expect(String(sent[0].html)).not.toContain('<script>');
    expect(String(sent[0].html)).toContain('A &amp; B');
  });

  it('reports a rejected request as a confirmed failure', async () => {
    failWith = 'api';
    expect(await sendReminderEmail(params)).toMatchObject({ status: 'failed', code: 'EMAIL_SEND_FAILED' });
  });

  it('reports a thrown request as unknown, because the email may have gone out', async () => {
    failWith = 'throw';
    expect(await sendReminderEmail(params)).toMatchObject({ status: 'unknown' });
  });

  it('fails without sending when the email service is not configured or the PDF is unusable', async () => {
    delete process.env.RESEND_API_KEY;
    expect(await sendReminderEmail(params)).toMatchObject({ status: 'failed', code: 'RESEND_NOT_CONFIGURED' });
    process.env.RESEND_API_KEY = 'test-key';
    expect(await sendReminderEmail({ ...params, pdfBuffer: Buffer.alloc(0) })).toMatchObject({
      status: 'failed',
      code: 'PDF_EMPTY',
    });
    expect(sent).toHaveLength(0);
  });
});
