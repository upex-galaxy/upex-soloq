import { beforeEach, describe, expect, it, mock } from 'bun:test';

const sent: Record<string, unknown>[] = [];

void mock.module('resend', () => ({
  Resend: class {
    emails = {
      send: async (payload: Record<string, unknown>) => {
        sent.push(payload);
        return { data: { id: 'msg_1' }, error: null };
      },
    };
  },
}));

const { sendInvoiceEmail } = await import('./email-service');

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
