import { describe, expect, it } from 'bun:test';
import type { SubscriptionSnapshot } from '@/adapters/billing';
import { saveReminderSettings, type ReminderSaveDeps } from './save';

const USER_ID = '11111111-1111-4111-8111-111111111111';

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
  row?: { id: string; enabled: boolean | null } | null;
  readError?: unknown;
  updatedRows?: { id: string }[];
  updateError?: unknown;
  insertError?: { code: string } | null;
}

function build(options: Options = {}) {
  const writes: { op: 'update' | 'insert'; values: Record<string, unknown> }[] = [];
  const user = options.user === undefined ? { id: USER_ID } : options.user;
  const row = options.row === undefined ? { id: 'row-1', enabled: true } : options.row;

  const table = {
    select: () => ({
      eq: () => ({
        maybeSingle: async () => ({ data: row, error: options.readError ?? null }),
      }),
    }),
    update: (values: Record<string, unknown>) => {
      writes.push({ op: 'update', values });
      return {
        eq: () => ({
          eq: () => ({
            select: async () => ({
              data: options.updatedRows ?? [{ id: 'row-1' }],
              error: options.updateError ?? null,
            }),
          }),
        }),
      };
    },
    insert: async (values: Record<string, unknown>) => {
      writes.push({ op: 'insert', values });
      return { error: options.insertError ?? null };
    },
  };

  const deps: ReminderSaveDeps = {
    getSupabase: async () =>
      ({
        auth: { getUser: async () => ({ data: { user }, error: null }) },
        from: () => table,
      }) as never,
    findSnapshot: async () => ({
      snapshot: options.snapshot === undefined ? snapshot() : options.snapshot,
      error: options.snapshotError ?? null,
    }),
  };
  return { deps, writes };
}

const request = (body: unknown) =>
  new Request('https://staging.example.com/api/reminder-settings', {
    method: 'PUT',
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

const valid = { enabled: true, frequency_days: 5, max_reminders: 4 };

describe('saveReminderSettings', () => {
  it('401 and no write without a session', async () => {
    const { deps, writes } = build({ user: null });
    const result = await saveReminderSettings({ request: request(valid) }, deps);
    expect(result.status).toBe(401);
    expect(writes).toHaveLength(0);
  });

  it('400 when the body is not JSON or enabled is not a boolean', async () => {
    const { deps, writes } = build();
    expect((await saveReminderSettings({ request: request('nope') }, deps)).status).toBe(400);
    expect((await saveReminderSettings({ request: request({ ...valid, enabled: 'yes' }) }, deps)).status).toBe(400);
    expect(writes).toHaveLength(0);
  });

  it('updates only enabled, frequency, maximum and the timestamp, never the custom texts', async () => {
    const { deps, writes } = build();
    const result = await saveReminderSettings({ request: request(valid) }, deps);
    expect(result.status).toBe(200);
    expect(writes).toHaveLength(1);
    expect(Object.keys(writes[0].values).sort()).toEqual(['enabled', 'frequency_days', 'max_reminders', 'updated_at']);
    expect(writes[0].values).toMatchObject({ enabled: true, frequency_days: 5, max_reminders: 4 });
  });

  it('creates the record when the user has none', async () => {
    const { deps, writes } = build({ row: null });
    const result = await saveReminderSettings({ request: request(valid) }, deps);
    expect(result.status).toBe(200);
    expect(writes[0].op).toBe('insert');
    expect(writes[0].values).toMatchObject({ user_id: USER_ID, frequency_days: 5 });
  });

  it.each([
    [{ ...valid, frequency_days: 0 }, 'frequency'],
    [{ ...valid, frequency_days: 31 }, 'frequency'],
    [{ ...valid, frequency_days: 7.5 }, 'frequency'],
    [{ ...valid, frequency_days: '' }, 'frequency'],
    [{ ...valid, frequency_days: 'abc' }, 'frequency'],
    [{ ...valid, max_reminders: 11 }, 'maxReminders'],
    [{ ...valid, max_reminders: 2.5 }, 'maxReminders'],
    [{ ...valid, max_reminders: null }, 'maxReminders'],
  ])('422 and no write for %p', async (body, field) => {
    const { deps, writes } = build();
    const result = await saveReminderSettings({ request: request(body) }, deps);
    expect(result.status).toBe(422);
    expect(Object.keys(result.body.errors ?? {})).toContain(field);
    expect(writes).toHaveLength(0);
  });

  it('one invalid value stops the whole save', async () => {
    const { deps, writes } = build();
    const result = await saveReminderSettings(
      { request: request({ enabled: true, frequency_days: 5, max_reminders: 15 }) },
      deps
    );
    expect(result.status).toBe(422);
    expect(writes).toHaveLength(0);
  });

  it('turning off with an invalid value only switches reminders off', async () => {
    const { deps, writes } = build({ row: { id: 'row-1', enabled: true } });
    const result = await saveReminderSettings(
      { request: request({ enabled: false, frequency_days: 45, max_reminders: 4 }) },
      deps
    );
    expect(result.status).toBe(200);
    expect(Object.keys(writes[0].values).sort()).toEqual(['enabled', 'updated_at']);
    expect(writes[0].values.enabled).toBe(false);
  });

  it('an invalid value while reminders stay off is rejected', async () => {
    const { deps, writes } = build({ row: { id: 'row-1', enabled: false } });
    const result = await saveReminderSettings(
      { request: request({ enabled: false, frequency_days: 45, max_reminders: 4 }) },
      deps
    );
    expect(result.status).toBe(422);
    expect(writes).toHaveLength(0);
  });

  it('turning off with valid values saves all three', async () => {
    const { deps, writes } = build();
    await saveReminderSettings({ request: request({ ...valid, enabled: false }) }, deps);
    expect(writes[0].values).toMatchObject({ enabled: false, frequency_days: 5, max_reminders: 4 });
  });

  it('saves for a subscriber cancelled before the end and one in grace', async () => {
    const future = new Date(Date.now() + 5 * 86_400_000).toISOString();
    const ending = build({ snapshot: snapshot({ cancelAtPeriodEnd: true, currentPeriodEnd: future }) });
    expect((await saveReminderSettings({ request: request(valid) }, ending.deps)).status).toBe(200);

    const grace = build({
      snapshot: snapshot({ status: 'past_due', pastDueSince: new Date(Date.now() - 2 * 86_400_000).toISOString() }),
    });
    expect((await saveReminderSettings({ request: request(valid) }, grace.deps)).status).toBe(200);
  });

  it('403 pro_required and no write for free, ended or missing subscriptions', async () => {
    const past = new Date(Date.now() - 86_400_000).toISOString();
    const cases = [
      snapshot({ plan: 'free' }),
      snapshot({ cancelAtPeriodEnd: true, currentPeriodEnd: past }),
      snapshot({ status: 'canceled' }),
      null,
    ];
    for (const snap of cases) {
      const { deps, writes } = build({ snapshot: snap });
      const result = await saveReminderSettings({ request: request(valid) }, deps);
      expect(result.status).toBe(403);
      expect(result.body.code).toBe('pro_required');
      expect(writes).toHaveLength(0);
    }
  });

  it('403 payment_pending after the grace period, with the payment message', async () => {
    const { deps, writes } = build({
      snapshot: snapshot({ status: 'past_due', pastDueSince: new Date(Date.now() - 9 * 86_400_000).toISOString() }),
    });
    const result = await saveReminderSettings({ request: request(valid) }, deps);
    expect(result.status).toBe(403);
    expect(result.body.code).toBe('payment_pending');
    expect(result.body.error).toContain('Tu pago está pendiente');
    expect(writes).toHaveLength(0);
  });

  it('503 plan_unknown and no write when the plan cannot be checked', async () => {
    const { deps, writes } = build({ snapshotError: new Error('down') });
    const result = await saveReminderSettings({ request: request(valid) }, deps);
    expect(result.status).toBe(503);
    expect(result.body.code).toBe('plan_unknown');
    expect(writes).toHaveLength(0);
  });

  it('treats an update that changes zero rows as a Pro rejection', async () => {
    const { deps } = build({ updatedRows: [] });
    const result = await saveReminderSettings({ request: request(valid) }, deps);
    expect(result.status).toBe(403);
    expect(result.body.code).toBe('pro_required');
  });

  it('treats a row-level-security insert error as a Pro rejection', async () => {
    const { deps } = build({ row: null, insertError: { code: '42501' } });
    const result = await saveReminderSettings({ request: request(valid) }, deps);
    expect(result.status).toBe(403);
  });

  it('500 save_failed when the database write fails', async () => {
    const { deps } = build({ updateError: new Error('boom') });
    const result = await saveReminderSettings({ request: request(valid) }, deps);
    expect(result.status).toBe(500);
    expect(result.body.code).toBe('save_failed');
  });

  it('ignores a user id sent in the body', async () => {
    const { deps, writes } = build({ row: null });
    await saveReminderSettings({ request: request({ ...valid, user_id: 'someone-else' }) }, deps);
    expect(writes[0].values.user_id).toBe(USER_ID);
  });
});
