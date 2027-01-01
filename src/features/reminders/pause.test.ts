import { describe, expect, it } from 'bun:test';
import type { SubscriptionSnapshot } from '@/adapters/billing';
import { PAYMENT_PENDING_MESSAGE, PLAN_UNKNOWN_MESSAGE } from '@/lib/pro-gate';
import { PRO_REQUIRED_MESSAGE, SAVE_FAILED_MESSAGE } from '@/lib/reminder-settings';
import { ALREADY_PAUSED_MESSAGE, NOTE_TOO_LONG_MESSAGE, PAUSE_STATUS_MESSAGE } from '@/lib/invoice-reminder-pause';
import { pauseInvoiceReminders, resumeInvoiceReminders, type ReminderPauseDeps } from './pause';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const INVOICE_ID = '44444444-4444-4444-8444-444444444444';

function snapshot(overrides: Partial<SubscriptionSnapshot> = {}): SubscriptionSnapshot {
  return {
    plan: 'pro',
    status: 'active',
    stripeCustomerId: 'cus_own',
    updatedAt: null,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    cancelAt: null,
    pastDueSince: null,
    ...overrides,
  };
}

interface Options {
  user?: { id: string } | null;
  snapshot?: SubscriptionSnapshot | null;
  snapshotError?: unknown;
  rpcError?: { message: string } | null;
  rpcThrows?: boolean;
  storedNote?: string | null;
  storedMissing?: boolean;
  readError?: { message: string } | null;
}

function build(options: Options = {}) {
  const calls: { name: string; args: Record<string, unknown> }[] = [];
  let lastRequested: string | null = null;
  const user = options.user === undefined ? { id: USER_ID } : options.user;
  const deps: ReminderPauseDeps = {
    getSupabase: async () =>
      ({
        auth: { getUser: async () => ({ data: { user }, error: null }) },
        rpc: async (name: string, args: Record<string, unknown>) => {
          calls.push({ name, args });
          if (options.rpcThrows) throw new Error('network down');
          if (name === 'pause_invoice_reminders' && !options.rpcError) lastRequested = args.p_note as string | null;
          return { data: null, error: options.rpcError ?? null };
        },
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => {
                if (options.readError) return { data: null, error: options.readError };
                if (options.storedMissing) return { data: null, error: null };
                const note = options.storedNote === undefined ? lastRequested : options.storedNote;
                return { data: { note }, error: null };
              },
            }),
          }),
        }),
      }) as never,
    findSnapshot: async () => ({
      snapshot: options.snapshot === undefined ? snapshot() : options.snapshot,
      error: options.snapshotError ?? null,
    }),
  };
  return { deps, calls };
}

const request = (body?: unknown) =>
  new Request('https://staging.example.com/api/invoices/x/reminder-pause', {
    method: 'POST',
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });

const pause = (options: Options, extra: { body?: unknown; id?: string } = {}) => {
  const { deps, calls } = build(options);
  const { body, id } = extra;
  const invoiceId = id ?? INVOICE_ID;
  return pauseInvoiceReminders({ request: request(body), invoiceId }, deps).then((result) => ({ result, calls }));
};

const resume = (options: Options) => {
  const { deps, calls } = build(options);
  const invoiceId = INVOICE_ID;
  return resumeInvoiceReminders({ request: request(), invoiceId }, deps).then((result) => ({ result, calls }));
};

describe('pauseInvoiceReminders', () => {
  it('AC1 pauses through the database function with the note', async () => {
    const { result, calls } = await pause({}, { body: { note: 'Cliente de vacaciones hasta 15/3' } });
    expect(result.status).toBe(200);
    expect(calls).toEqual([
      { name: 'pause_invoice_reminders', args: { p_invoice_id: INVOICE_ID, p_note: 'Cliente de vacaciones hasta 15/3' } },
    ]);
  });

  it('AC2 and AC18 sends no note when it is missing or only spaces', async () => {
    expect((await pause({})).calls[0].args.p_note).toBeNull();
    expect((await pause({}, { body: { note: '   ' } })).calls[0].args.p_note).toBeNull();
  });

  it('AC18 and N11 rejects a note of 201 characters without writing, and accepts 200', async () => {
    const tooLong = await pause({}, { body: { note: 'a'.repeat(201) } });
    expect(tooLong.result).toEqual({ status: 422, body: { code: 'invalid', error: NOTE_TOO_LONG_MESSAGE } });
    expect(tooLong.calls).toHaveLength(0);
    const exact = await pause({}, { body: { note: 'a'.repeat(200) } });
    expect(exact.result.status).toBe(200);
    expect(exact.calls[0].args.p_note).toBe('a'.repeat(200));
  });

  it('401 and no write without a session', async () => {
    const { result, calls } = await pause({ user: null });
    expect(result.status).toBe(401);
    expect(calls).toHaveLength(0);
  });

  it('404 and no write for an id that is not a UUID', async () => {
    const { result, calls } = await pause({}, { id: 'not-a-uuid' });
    expect(result.status).toBe(404);
    expect(calls).toHaveLength(0);
  });

  it('AC9 and I1 rejects a Free user, a canceled plan and a missing subscription before writing', async () => {
    for (const snap of [snapshot({ plan: 'free' }), snapshot({ status: 'canceled' }), null]) {
      const { result, calls } = await pause({ snapshot: snap });
      expect(result).toEqual({ status: 403, body: { code: 'pro_required', error: PRO_REQUIRED_MESSAGE } });
      expect(calls).toHaveLength(0);
    }
    expect(PRO_REQUIRED_MESSAGE).toBe('Los recordatorios automáticos requieren Pro.');
  });

  it('AC9 shows the payment message once the grace period is over', async () => {
    const { result, calls } = await pause({
      snapshot: snapshot({ status: 'past_due', pastDueSince: '2020-01-01T00:00:00Z' }),
    });
    expect(result.status).toBe(403);
    expect(result.body.code).toBe('payment_pending');
    expect(result.body.error).toContain(PAYMENT_PENDING_MESSAGE);
    expect(calls).toHaveLength(0);
  });

  it('P11 lets a subscriber with a pending cancellation pause while access lasts', async () => {
    const future = new Date(Date.now() + 5 * 86_400_000).toISOString();
    const { result } = await pause({ snapshot: snapshot({ cancelAtPeriodEnd: true, currentPeriodEnd: future }) });
    expect(result.status).toBe(200);
  });

  it('N6 cannot confirm the plan, so it does not write', async () => {
    const { result, calls } = await pause({ snapshotError: new Error('db down') });
    expect(result).toEqual({ status: 503, body: { code: 'plan_unknown', error: PLAN_UNKNOWN_MESSAGE } });
    expect(calls).toHaveLength(0);
  });

  it('SQ-664 answers 409 already_paused when the stored note differs from the requested one', async () => {
    const { result } = await pause({ storedNote: 'Primera nota' }, { body: { note: 'Segunda nota' } });
    expect(result).toEqual({ status: 409, body: { code: 'already_paused', error: ALREADY_PAUSED_MESSAGE } });
    expect(ALREADY_PAUSED_MESSAGE).toBe(
      'Los recordatorios de esta factura ya estaban pausados. Reanúdalos para cambiar la nota.'
    );
  });

  it('SQ-664 answers 409 when the stored pause has no note and a note was requested, and the reverse', async () => {
    expect((await pause({ storedNote: null }, { body: { note: 'Nueva' } })).result.status).toBe(409);
    expect((await pause({ storedNote: 'Vieja' }, { body: {} })).result.status).toBe(409);
  });

  it('SQ-664 keeps the same note twice as a success', async () => {
    const { result } = await pause({ storedNote: 'Misma nota' }, { body: { note: 'Misma nota' } });
    expect(result.status).toBe(200);
    expect((await pause({ storedNote: null }, { body: {} })).result.status).toBe(200);
  });

  it('SQ-664 does not report success when the stored pause cannot be read back', async () => {
    const missing = await pause({ storedMissing: true }, { body: { note: 'x' } });
    expect(missing.result).toEqual({ status: 500, body: { code: 'save_failed', error: SAVE_FAILED_MESSAGE } });
    const failed = await pause({ readError: { message: 'boom' } }, { body: { note: 'x' } });
    expect(failed.result.status).toBe(500);
  });

  it('AC9 maps a database refusal for Pro access that ended in between', async () => {
    const { result } = await pause({ rpcError: { message: 'pro_required' } });
    expect(result).toEqual({ status: 403, body: { code: 'pro_required', error: PRO_REQUIRED_MESSAGE } });
  });

  it('AC12 and N9 answers not found for an invoice of another freelancer', async () => {
    const { result } = await pause({ rpcError: { message: 'invoice_not_found' } });
    expect(result.status).toBe(404);
    expect(result.body.code).toBe('not_found');
  });

  it('AC5 and N10 rejects an invoice that is a draft, paid or cancelled', async () => {
    const { result } = await pause({ rpcError: { message: 'invoice_status' } });
    expect(result).toEqual({ status: 409, body: { code: 'invoice_status', error: PAUSE_STATUS_MESSAGE } });
  });

  it('AC11 and N7 answers the save message when the change cannot be saved', async () => {
    const failed = await pause({ rpcError: { message: 'connection reset' } });
    expect(failed.result).toEqual({ status: 500, body: { code: 'save_failed', error: SAVE_FAILED_MESSAGE } });
    const thrown = await pause({ rpcThrows: true });
    expect(thrown.result).toEqual({ status: 500, body: { code: 'save_failed', error: SAVE_FAILED_MESSAGE } });
    expect(SAVE_FAILED_MESSAGE).toBe('No pudimos guardar los cambios. Inténtalo de nuevo.');
  });
});

describe('resumeInvoiceReminders', () => {
  it('AC4 resumes through the database function', async () => {
    const { result, calls } = await resume({});
    expect(result.status).toBe(200);
    expect(calls).toEqual([{ name: 'resume_invoice_reminders', args: { p_invoice_id: INVOICE_ID } }]);
  });

  it('AC12 rejects another freelancer and AC14 a user without Pro', async () => {
    expect((await resume({ rpcError: { message: 'invoice_not_found' } })).result.status).toBe(404);
    const free = await resume({ snapshot: snapshot({ plan: 'free' }) });
    expect(free.result.status).toBe(403);
    expect(free.calls).toHaveLength(0);
  });

  it('AC13 answers the save message when resuming fails', async () => {
    const { result } = await resume({ rpcError: { message: 'timeout' } });
    expect(result).toEqual({ status: 500, body: { code: 'save_failed', error: SAVE_FAILED_MESSAGE } });
  });

  it('401 without a session', async () => {
    expect((await resume({ user: null })).result.status).toBe(401);
  });
});
