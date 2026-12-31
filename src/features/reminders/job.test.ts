import { describe, expect, it } from 'bun:test';
import type { ReminderStore } from '@/adapters/reminders';
import { runReminderJob, type ReminderJobDeps } from './job';

const SECRET = 'a-secret-with-enough-length';
const USER = '11111111-1111-4111-8111-111111111111';

function request(authorization?: string, method = 'GET') {
  return new Request('https://staging.example.com/api/cron/invoice-reminders', {
    method,
    headers: authorization ? { authorization } : {},
  });
}

function build(env: ReminderJobDeps['env']) {
  const calls = { stores: 0, sends: 0, settingsReads: [] as (string[] | null)[] };
  const deps: ReminderJobDeps = {
    env,
    createDeps: () => {
      calls.stores += 1;
      const store = {
        listEnabledSettings: async ({ userIds }: { userIds: string[] | null }) => {
          calls.settingsReads.push(userIds);
          return [];
        },
      } as unknown as ReminderStore;
      return {
        store,
        sendEmail: async () => {
          calls.sends += 1;
          return { status: 'sent' as const };
        },
        renderPdf: async () => Buffer.from('pdf'),
        now: () => new Date('2027-01-22T14:00:00Z'),
        pause: async () => {},
      };
    },
  };
  return { deps, calls };
}

const renderPdf = async () => Buffer.from('pdf');

describe('runReminderJob', () => {
  it('AC19 rejects a caller without the secret before touching any data', async () => {
    const { deps, calls } = build({ CRON_SECRET: SECRET });
    for (const header of [undefined, 'Bearer nope-nope-nope-nope', 'Bearer ']) {
      const result = await runReminderJob({ request: request(header), renderPdf }, deps);
      expect(result.status).toBe(401);
    }
    expect(calls.stores).toBe(0);
    expect(calls.sends).toBe(0);
  });

  it('rejects every caller when the secret is not configured', async () => {
    const { deps, calls } = build({});
    const result = await runReminderJob({ request: request(`Bearer ${SECRET}`), renderPdf }, deps);
    expect(result.status).toBe(401);
    expect(calls.stores).toBe(0);
  });

  it('runs for the scheduler and for a holder of the secret, over GET and POST', async () => {
    const { deps, calls } = build({ CRON_SECRET: SECRET, REMINDERS_TEST_USER_IDS: USER });
    const get = await runReminderJob({ request: request(`Bearer ${SECRET}`), renderPdf }, deps);
    const post = await runReminderJob({ request: request(`Bearer ${SECRET}`, 'POST'), renderPdf }, deps);
    expect(get.status).toBe(200);
    expect(post.status).toBe(200);
    expect(calls.settingsReads).toEqual([[USER], [USER]]);
  });

  it('fails closed to the test list when the environment is not positively production', async () => {
    const { deps, calls } = build({ CRON_SECRET: SECRET, VERCEL_ENV: 'production' });
    const result = await runReminderJob({ request: request(`Bearer ${SECRET}`), renderPdf }, deps);
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ mode: 'test', users: 0 });
    expect(calls.settingsReads).toEqual([]);
  });

  it('reads every freelancer only in a positively identified production', async () => {
    const { deps, calls } = build({
      CRON_SECRET: SECRET,
      VERCEL_ENV: 'production',
      REMINDERS_ENVIRONMENT: 'production',
    });
    const result = await runReminderJob({ request: request(`Bearer ${SECRET}`), renderPdf }, deps);
    expect(result.body).toMatchObject({ mode: 'production' });
    expect(calls.settingsReads).toEqual([null]);
  });

  it('answers 500 without leaking details when the run blows up', async () => {
    const deps: ReminderJobDeps = {
      env: { CRON_SECRET: SECRET, VERCEL_ENV: 'production', REMINDERS_ENVIRONMENT: 'production' },
      createDeps: () => {
        throw new Error('SUPABASE_SERVICE_ROLE_KEY is required');
      },
    };
    const result = await runReminderJob({ request: request(`Bearer ${SECRET}`), renderPdf }, deps);
    expect(result.status).toBe(500);
    expect(JSON.stringify(result.body)).not.toContain('SERVICE_ROLE');
  });
});
