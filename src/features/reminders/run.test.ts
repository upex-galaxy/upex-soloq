import { describe, expect, it } from 'bun:test';
import { runInvoiceReminders } from './run';
import { CARLOS, OTHER, VALENTINA, harness, invoice, pro, world, type World } from './run.fixtures';

const production = { kind: 'production' } as const;

describe('runInvoiceReminders', () => {
  it('AC1 sends one reminder with count, history, reply-to and the PDF attached', async () => {
    const w = world({ invoices: [invoice({ id: 'a1', number: 'INV-2027-0042' })] });
    const h = harness(w);
    const summary = await runInvoiceReminders(production, h.deps);

    expect(summary.sent).toBe(1);
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0].to).toBe('a1@client.test');
    expect(h.sent[0].replyTo).toBe('hola@valentina.dev');
    expect(h.sent[0].total).toBe('1,500.00 USD');
    expect(h.sent[0].pdfBuffer.length).toBeGreaterThan(0);
    expect(w.invoices[0].count).toBe(1);
    expect(w.events).toEqual([{ invoiceId: 'a1', reminderNumber: 1 }]);
    expect(w.logs.map((l) => l.status)).toEqual(['sent']);
  });

  it('sends nothing the day before the frequency is reached', async () => {
    const w = world({ invoices: [invoice({ id: 'a1' })] });
    const h = harness(w, { now: '2027-01-21T14:00:00Z' });
    await runInvoiceReminders(production, h.deps);
    expect(h.sent).toHaveLength(0);
    expect(w.invoices[0].count).toBe(0);
  });

  it('AC5 and I2 never sends a second reminder when the check runs twice the same day', async () => {
    const w = world({ invoices: [invoice({ id: 'a1' })] });
    const h = harness(w);
    await runInvoiceReminders(production, h.deps);
    await runInvoiceReminders(production, h.deps);
    expect(h.sent).toHaveLength(1);
    expect(w.invoices[0].count).toBe(1);
  });

  it('I2 sends one email when two runs overlap', async () => {
    const w = world({ invoices: [invoice({ id: 'a1' })] });
    const h = harness(w);
    await Promise.all([runInvoiceReminders(production, h.deps), runInvoiceReminders(production, h.deps)]);
    expect(h.sent).toHaveLength(1);
    expect(w.invoices[0].count).toBe(1);
  });

  it('AC3 stops at the maximum', async () => {
    const w = world({ invoices: [invoice({ id: 'a1', count: 3 })], dispatches: [] });
    const h = harness(w);
    await runInvoiceReminders(production, h.deps);
    expect(h.sent).toHaveLength(0);
    expect(w.invoices[0].count).toBe(3);
  });

  it('AC6 and AC13 skip invoices that are paid, draft, cancelled or whose client was deleted', async () => {
    const w = world({
      invoices: [
        invoice({ id: 'p', status: 'paid' }),
        invoice({ id: 'd', status: 'draft' }),
        invoice({ id: 'c', status: 'cancelled' }),
        invoice({ id: 'x', clientActive: false }),
        invoice({ id: 'ok' }),
      ],
    });
    const h = harness(w);
    await runInvoiceReminders(production, h.deps);
    expect(h.sent.map((s) => s.to)).toEqual(['ok@client.test']);
  });

  it('skips an invoice that still reads as sent but has a registered payment', async () => {
    const w = world({ invoices: [invoice({ id: 'a1', payment: true }), invoice({ id: 'a2' })] });
    const h = harness(w);
    await runInvoiceReminders(production, h.deps);
    expect(h.sent.map((s) => s.to)).toEqual(['a2@client.test']);
  });

  it('AC15 sends the reminder of an invoice stored as overdue after a reverted payment', async () => {
    const w = world({
      invoices: [invoice({ id: 'a1', status: 'overdue', count: 2 })],
      dispatches: [{ id: 'old', invoiceId: 'a1', reservedOn: '2027-01-10', status: 'sent' }],
    });
    const h = harness(w);
    await runInvoiceReminders(production, h.deps);
    expect(h.sent).toHaveLength(1);
    expect(w.invoices[0].count).toBe(3);
  });

  it('AC7 and AC9 send nothing for Free users or when reminders are disabled', async () => {
    const w = world({
      settings: {
        [VALENTINA]: { userId: VALENTINA, enabled: true, frequencyDays: 7, maxReminders: 3 },
        [CARLOS]: { userId: CARLOS, enabled: true, frequencyDays: 7, maxReminders: 3 },
      },
      subscriptions: { [VALENTINA]: pro({ plan: 'pro', status: 'canceled' }), [CARLOS]: null },
      invoices: [invoice({ id: 'a1' }), invoice({ id: 'b1', userId: CARLOS })],
    });
    w.settings[VALENTINA] = { ...w.settings[VALENTINA], enabled: false };
    const h = harness(w);
    const summary = await runInvoiceReminders(production, h.deps);
    expect(h.sent).toHaveLength(0);
    expect(summary.skipped).toBe(1);
  });

  it('AC8 stops once the paid period has ended', async () => {
    const ending = pro({ cancelAtPeriodEnd: true, currentPeriodEnd: '2027-01-22T10:00:00Z' });
    const before = world({ subscriptions: { [VALENTINA]: ending }, invoices: [invoice({ id: 'a1' })] });
    const hBefore = harness(before, { now: '2027-01-22T09:00:00Z' });
    await runInvoiceReminders(production, hBefore.deps);
    expect(hBefore.sent).toHaveLength(1);

    const after = world({ subscriptions: { [VALENTINA]: ending }, invoices: [invoice({ id: 'a1' })] });
    const hAfter = harness(after, { now: '2027-01-22T14:00:00Z' });
    await runInvoiceReminders(production, hAfter.deps);
    expect(hAfter.sent).toHaveLength(0);
  });

  it('AC12 a confirmed failure does not count, logs history nothing and the others still go out', async () => {
    const w = world({ invoices: [invoice({ id: 'a1' }), invoice({ id: 'a2' })] });
    const h = harness(w, {
      send: async (params) =>
        params.to === 'a1@client.test'
          ? { status: 'failed', error: 'rejected', code: 'EMAIL_SEND_FAILED' }
          : { status: 'sent', messageId: 'm' },
    });
    const summary = await runInvoiceReminders(production, h.deps);
    expect(summary).toMatchObject({ sent: 1, failed: 1 });
    expect(w.invoices.find((i) => i.id === 'a1')!.count).toBe(0);
    expect(w.invoices.find((i) => i.id === 'a2')!.count).toBe(1);
    expect(w.events.map((e) => e.invoiceId)).toEqual(['a2']);
    expect(w.logs.find((l) => l.invoiceId === 'a1')?.status).toBe('failed');

    const next = harness(w, { now: '2027-01-23T14:00:00Z' });
    await runInvoiceReminders(production, next.deps);
    expect(next.sent.map((s) => s.to)).toEqual(['a1@client.test']);
  });

  it('AC12 and N13 a PDF that cannot be produced is a failure and reserves nothing', async () => {
    const w = world({ invoices: [invoice({ id: 'a1' }), invoice({ id: 'a2' })] });
    const h = harness(w, {
      renderPdf: async (id) => {
        if (id === 'a1') throw new Error('render failed');
        return Buffer.from('%PDF');
      },
    });
    const summary = await runInvoiceReminders(production, h.deps);
    expect(summary).toMatchObject({ sent: 1, failed: 1 });
    expect(w.dispatches.filter((d) => d.invoiceId === 'a1')).toHaveLength(0);
    expect(w.invoices.find((i) => i.id === 'a1')!.count).toBe(0);
  });

  it('treats an empty PDF as a failure', async () => {
    const w = world({ invoices: [invoice({ id: 'a1' })] });
    const h = harness(w, { renderPdf: async () => Buffer.alloc(0) });
    const summary = await runInvoiceReminders(production, h.deps);
    expect(summary.failed).toBe(1);
    expect(h.sent).toHaveLength(0);
  });

  it('AC14 an interrupted send keeps the reservation: counted, no history, no repeat in the cycle', async () => {
    const w = world({ invoices: [invoice({ id: 'a1' })] });
    const interrupted = harness(w, { send: async () => ({ status: 'unknown', error: 'timeout' }) });
    const summary = await runInvoiceReminders(production, interrupted.deps);
    expect(summary.unknown).toBe(1);
    expect(w.invoices[0].count).toBe(1);
    expect(w.events).toHaveLength(0);

    const sameDay = harness(w);
    await runInvoiceReminders(production, sameDay.deps);
    const nextDay = harness(w, { now: '2027-01-23T14:00:00Z' });
    await runInvoiceReminders(production, nextDay.deps);
    expect(sameDay.sent).toHaveLength(0);
    expect(nextDay.sent).toHaveLength(0);

    const afterFrequency = harness(w, { now: '2027-01-29T14:00:00Z' });
    await runInvoiceReminders(production, afterFrequency.deps);
    expect(afterFrequency.sent).toHaveLength(1);
  });

  it('AC14 a send that throws is also treated as unknown', async () => {
    const w = world({ invoices: [invoice({ id: 'a1' })] });
    const h = harness(w, {
      send: async () => {
        throw new Error('socket closed');
      },
    });
    const summary = await runInvoiceReminders(production, h.deps);
    expect(summary.unknown).toBe(1);
    expect(w.invoices[0].count).toBe(1);
  });

  it('AC17 does not send when the invoice is paid right before its turn', async () => {
    const w = world({ invoices: [invoice({ id: 'a1' })] });
    const h = harness(w);
    const store = h.deps.store;
    const reserve = store.reserve;
    store.reserve = async (input) => {
      w.invoices[0].payment = true;
      w.invoices[0].status = 'paid';
      return reserve(input);
    };
    await runInvoiceReminders(production, h.deps);
    expect(h.sent).toHaveLength(0);
    expect(w.invoices[0].count).toBe(0);
  });

  it('re-checks Pro access right before sending', async () => {
    const w = world({ invoices: [invoice({ id: 'a1' })] });
    const h = harness(w);
    let calls = 0;
    const find = h.deps.store.findSubscription;
    h.deps.store.findSubscription = async (userId) => {
      calls += 1;
      if (calls >= 2) return { snapshot: pro({ status: 'canceled' }), error: null };
      return find(userId);
    };
    await runInvoiceReminders(production, h.deps);
    expect(h.sent).toHaveLength(0);
  });

  it('I5 uses each freelancer own data', async () => {
    const w = world({
      settings: {
        [VALENTINA]: { userId: VALENTINA, enabled: true, frequencyDays: 7, maxReminders: 3 },
        [CARLOS]: { userId: CARLOS, enabled: true, frequencyDays: 30, maxReminders: 3 },
      },
      subscriptions: { [VALENTINA]: pro(), [CARLOS]: pro() },
      invoices: [invoice({ id: 'a1' }), invoice({ id: 'b1', userId: CARLOS })],
    });
    const h = harness(w);
    await runInvoiceReminders(production, h.deps);
    expect(h.sent.map((s) => s.to)).toEqual(['a1@client.test']);
  });

  it('I7 processes every eligible invoice across several pages', async () => {
    const invoices = Array.from({ length: 250 }, (_, n) => invoice({ id: `i${String(n).padStart(4, '0')}` }));
    const w = world({ invoices });
    const h = harness(w);
    const summary = await runInvoiceReminders(production, h.deps);
    expect(summary.sent).toBe(250);
    expect(new Set(h.sent.map((s) => s.to)).size).toBe(250);
  });

  it('keeps going when one freelancer fails', async () => {
    const w = world({
      settings: {
        [VALENTINA]: { userId: VALENTINA, enabled: true, frequencyDays: 7, maxReminders: 3 },
        [CARLOS]: { userId: CARLOS, enabled: true, frequencyDays: 7, maxReminders: 3 },
      },
      subscriptions: { [VALENTINA]: pro(), [CARLOS]: pro() },
      invoices: [invoice({ id: 'a1' }), invoice({ id: 'b1', userId: CARLOS })],
    });
    const h = harness(w);
    const find = h.deps.store.findSubscription;
    h.deps.store.findSubscription = async (userId) => {
      if (userId === VALENTINA) throw new Error('db down');
      return find(userId);
    };
    const summary = await runInvoiceReminders(production, h.deps);
    expect(summary.errors).toBe(1);
    expect(h.sent.map((s) => s.to)).toEqual(['b1@client.test']);
  });
});

describe('runInvoiceReminders outside production (AC20, I8)', () => {
  function twoFreelancers(): World {
    return world({
      settings: {
        [VALENTINA]: { userId: VALENTINA, enabled: true, frequencyDays: 7, maxReminders: 3 },
        [OTHER]: { userId: OTHER, enabled: true, frequencyDays: 7, maxReminders: 3 },
      },
      subscriptions: { [VALENTINA]: pro(), [OTHER]: pro() },
      invoices: [invoice({ id: 'a1' }), invoice({ id: 'o1', userId: OTHER })],
    });
  }

  it('emails only the listed test freelancers and leaves the others untouched', async () => {
    const w = twoFreelancers();
    const h = harness(w);
    const summary = await runInvoiceReminders({ kind: 'test', userIds: [VALENTINA] }, h.deps);
    expect(summary.mode).toBe('test');
    expect(h.sent.map((s) => s.to)).toEqual(['a1@client.test']);
    expect(w.invoices.find((i) => i.id === 'o1')!.count).toBe(0);
    expect(w.dispatches.some((d) => d.invoiceId === 'o1')).toBe(false);
    expect(w.touchedUsers.has(OTHER)).toBe(false);
  });

  it('sends to nobody and reads nothing when the list is empty', async () => {
    const w = twoFreelancers();
    const h = harness(w);
    const summary = await runInvoiceReminders({ kind: 'test', userIds: [] }, h.deps);
    expect(h.sent).toHaveLength(0);
    expect(summary.users).toBe(0);
    expect(w.touchedUsers.size).toBe(0);
  });
});

describe('paused invoices (SQ-62)', () => {
  it('AC3 skips only the paused invoice and leaves its count untouched', async () => {
    const w = world({
      invoices: [
        invoice({ id: 'a1', number: 'INV-2027-0042', count: 1, paused: true }),
        invoice({ id: 'a2', number: 'INV-2027-0043' }),
      ],
    });
    const h = harness(w);
    const summary = await runInvoiceReminders(production, h.deps);

    expect(summary.sent).toBe(1);
    expect(h.sent.map((m) => m.invoiceNumber)).toEqual(['INV-2027-0043']);
    expect(w.invoices[0].count).toBe(1);
    expect(w.dispatches.every((d) => d.invoiceId !== 'a1')).toBe(true);
  });

  it('I2 the reservation itself refuses a paused invoice', async () => {
    const w = world({ invoices: [invoice({ id: 'a1', paused: true })] });
    const h = harness(w);
    expect(await h.deps.store.reserve({ invoiceId: 'a1', today: '2027-01-22' })).toBeNull();
    expect(w.invoices[0].count).toBe(0);
  });

  it('AC4 and B2 sends exactly one reminder after a long pause and keeps the frequency after it', async () => {
    const w = world({
      invoices: [invoice({ id: 'a1', count: 1, paused: true })],
      dispatches: [{ id: 'd0', invoiceId: 'a1', reservedOn: '2027-01-01', status: 'sent' }],
    });
    const h = harness(w);
    await runInvoiceReminders(production, h.deps);
    expect(h.sent).toHaveLength(0);

    w.invoices[0].paused = false;
    await runInvoiceReminders(production, h.deps);
    expect(h.sent).toHaveLength(1);
    expect(w.invoices[0].count).toBe(2);

    const next = harness(w, { now: '2027-01-28T14:00:00Z' });
    await runInvoiceReminders(production, next.deps);
    expect(next.sent).toHaveLength(0);
    const later = harness(w, { now: '2027-01-29T14:00:00Z' });
    await runInvoiceReminders(production, later.deps);
    expect(later.sent).toHaveLength(1);
  });

  it('AC4 resuming does not shorten the frequency', async () => {
    const w = world({
      invoices: [invoice({ id: 'a1', count: 1, paused: true })],
      dispatches: [{ id: 'd0', invoiceId: 'a1', reservedOn: '2027-01-20', status: 'sent' }],
    });
    w.invoices[0].paused = false;
    const h = harness(w, { now: '2027-01-22T14:00:00Z' });
    await runInvoiceReminders(production, h.deps);
    expect(h.sent).toHaveLength(0);
  });

  it('AC17 and B4 a pause saved before the reservation stops today reminder', async () => {
    const w = world({ invoices: [invoice({ id: 'a1' })] });
    const h = harness(w, {
      renderPdf: async () => {
        w.invoices[0].paused = true;
        return Buffer.from('%PDF-1.4');
      },
    });
    await runInvoiceReminders(production, h.deps);
    expect(h.sent).toHaveLength(0);
    expect(w.invoices[0].count).toBe(0);
  });

  it('AC17 and B5 a pause saved after the reservation lets that email go out, counted, and stops the next', async () => {
    const w = world({ invoices: [invoice({ id: 'a1' })] });
    w.beforeSend = (id) => {
      w.invoices.find((i) => i.id === id)!.paused = true;
    };
    const h = harness(w);
    await runInvoiceReminders(production, h.deps);
    expect(h.sent).toHaveLength(1);
    expect(w.invoices[0].count).toBe(1);

    const later = harness(w, { now: '2027-01-29T14:00:00Z' });
    await runInvoiceReminders(production, later.deps);
    expect(later.sent).toHaveLength(0);
  });

  it('AC8 AC16 the pause holds when Pro returns', async () => {
    const w = world({
      invoices: [invoice({ id: 'a1', paused: true })],
      subscriptions: { [VALENTINA]: pro({ status: 'canceled' }) },
    });
    await runInvoiceReminders(production, harness(w).deps);
    w.subscriptions[VALENTINA] = pro();
    const h = harness(w);
    await runInvoiceReminders(production, h.deps);
    expect(h.sent).toHaveLength(0);
  });

  it('I7 a failed send released while paused restores the count and is not retried', async () => {
    const w = world({ invoices: [invoice({ id: 'a1' })] });
    w.beforeSend = (id) => {
      w.invoices.find((i) => i.id === id)!.paused = true;
    };
    const h = harness(w, { send: async () => ({ status: 'failed', error: 'boom', code: 'boom' }) });
    await runInvoiceReminders(production, h.deps);
    expect(w.invoices[0].count).toBe(0);
    const again = harness(w);
    await runInvoiceReminders(production, again.deps);
    expect(again.sent).toHaveLength(0);
  });
});

