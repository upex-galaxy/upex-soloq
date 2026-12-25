import { describe, expect, it } from 'bun:test';
import type { SubscriptionSnapshot } from '@/adapters/billing';
import { createBillingPortal, type PortalDeps } from './portal';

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

function build(options: {
  user?: { id: string } | null;
  snapshot?: SubscriptionSnapshot | null;
  snapshotError?: unknown;
  url?: string | null;
  stripeFails?: boolean;
}) {
  const sessions: Record<string, unknown>[] = [];
  const lookups: string[] = [];
  const user = options.user === undefined ? { id: USER_ID } : options.user;
  const deps: PortalDeps = {
    getSupabase: async () =>
      ({ auth: { getUser: async () => ({ data: { user }, error: null }) } }) as never,
    findSnapshot: async ({ userId }) => {
      lookups.push(userId);
      return { snapshot: options.snapshot === undefined ? snapshot() : options.snapshot, error: options.snapshotError ?? null };
    },
    stripe: {
      billingPortal: {
        sessions: {
          create: async (params: Record<string, unknown>) => {
            if (options.stripeFails) throw new Error('stripe down');
            sessions.push(params);
            return { url: options.url === undefined ? 'https://billing.stripe.com/p/session/test' : options.url };
          },
        },
      },
    } as never,
  };
  return { deps, sessions, lookups };
}

const request = (body?: unknown) =>
  new Request('https://staging.example.com/api/billing/portal', {
    method: 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
  });

describe('createBillingPortal', () => {
  it('401 and no portal session when unauthenticated', async () => {
    const { deps, sessions } = build({ user: null });
    const result = await createBillingPortal({ request: request() }, deps);
    expect(result.status).toBe(401);
    expect(sessions).toHaveLength(0);
  });

  it('opens the portal for the customer stored for the authenticated user only', async () => {
    const { deps, sessions, lookups } = build({});
    const result = await createBillingPortal(
      { request: request({ customer: 'cus_victim', user_id: 'attacker' }) },
      deps
    );
    expect(result).toEqual({ status: 200, body: { url: 'https://billing.stripe.com/p/session/test' } });
    expect(lookups).toEqual([USER_ID]);
    expect(sessions).toEqual([
      { customer: 'cus_own', return_url: 'https://staging.example.com/settings?upgrade=portal' },
    ]);
  });

  it('allows a Pro user whose payment is past_due, inside or after the grace, to reach the portal', async () => {
    const recent = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
    const old = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString();
    for (const pastDueSince of [recent, old]) {
      const { deps, sessions } = build({ snapshot: snapshot({ status: 'past_due', pastDueSince }) });
      const result = await createBillingPortal({ request: request() }, deps);
      expect(result.status).toBe(200);
      expect(sessions).toHaveLength(1);
    }
  });

  it('403 for a former subscriber: canceled, or a cancellation whose period already ended', async () => {
    const ended = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    for (const value of [
      snapshot({ status: 'canceled' }),
      snapshot({ cancelAtPeriodEnd: true, currentPeriodEnd: ended }),
      snapshot({ cancelAt: ended }),
    ]) {
      const { deps, sessions } = build({ snapshot: value });
      const result = await createBillingPortal({ request: request() }, deps);
      expect(result.status).toBe(403);
      expect(sessions).toHaveLength(0);
    }
  });

  it('403 and no portal session for a Free user, even with a Stripe customer', async () => {
    const { deps, sessions } = build({ snapshot: snapshot({ plan: 'free' }) });
    const result = await createBillingPortal({ request: request() }, deps);
    expect(result.status).toBe(403);
    expect(sessions).toHaveLength(0);
  });

  it('403 when there is no subscription row, or a Free user has no Stripe customer', async () => {
    for (const value of [null, snapshot({ plan: 'free', stripeCustomerId: null })]) {
      const { deps, sessions } = build({ snapshot: value });
      const result = await createBillingPortal({ request: request() }, deps);
      expect(result.status).toBe(403);
      expect(sessions).toHaveLength(0);
    }
  });

  it('answers the portal error, never a new customer, when a Pro user has no Stripe customer', async () => {
    const { deps, sessions } = build({ snapshot: snapshot({ stripeCustomerId: null }) });
    const result = await createBillingPortal({ request: request() }, deps);
    expect(result.status).toBe(500);
    expect(result.body.error).toBe(
      'No pudimos abrir el portal de facturación. Inténtalo de nuevo en un momento.'
    );
    expect(sessions).toHaveLength(0);
  });

  it('500 when the subscription lookup fails', async () => {
    const { deps, sessions } = build({ snapshotError: new Error('db') });
    const result = await createBillingPortal({ request: request() }, deps);
    expect(result.status).toBe(500);
    expect(sessions).toHaveLength(0);
  });

  it('500 when Stripe fails or returns no url', async () => {
    const failing = build({ stripeFails: true });
    const failed = await createBillingPortal({ request: request() }, failing.deps);
    expect(failed.status).toBe(500);
    expect(failed.body.error).toBe('No pudimos abrir el portal de facturación. Inténtalo de nuevo en un momento.');
    const noUrl = build({ url: null });
    expect((await createBillingPortal({ request: request() }, noUrl.deps)).status).toBe(500);
  });
});
