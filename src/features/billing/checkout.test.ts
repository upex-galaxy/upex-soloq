import { describe, expect, it } from 'bun:test';
import { createProCheckout, type CheckoutDeps } from './checkout';

const USER_ID = '11111111-1111-4111-8111-111111111111';

interface Harness {
  deps: CheckoutDeps;
  created: Record<string, unknown>[];
}

function build(options: {
  user?: { id: string; email?: string } | null;
  snapshot?: Awaited<ReturnType<CheckoutDeps['findSnapshot']>>;
  url?: string | null;
}): Harness {
  const created: Record<string, unknown>[] = [];
  const user = options.user === undefined ? { id: USER_ID, email: 'ana@example.com' } : options.user;
  const deps: CheckoutDeps = {
    getSupabase: async () =>
      ({
        auth: { getUser: async () => ({ data: { user }, error: null }) },
      }) as never,
    findSnapshot: async () => options.snapshot ?? { snapshot: null, error: null },
    stripe: {
      checkout: {
        sessions: {
          create: async (params: Record<string, unknown>) => {
            created.push(params);
            return { url: options.url === undefined ? 'https://checkout.stripe.com/c/pay/cs_test' : options.url };
          },
        },
      },
    } as never,
    priceId: 'price_test_pro',
  };
  return { deps, created };
}

const request = (body?: unknown) =>
  new Request('https://staging.example.com/api/billing/checkout', {
    method: 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
  });

describe('createProCheckout', () => {
  it('401 and no Stripe session when unauthenticated', async () => {
    const { deps, created } = build({ user: null });
    const result = await createProCheckout({ request: request() }, deps);
    expect(result.status).toBe(401);
    expect(created).toHaveLength(0);
  });

  it('creates a subscription session carrying the server-side user id', async () => {
    const { deps, created } = build({});
    const result = await createProCheckout(
      { request: request({ user_id: 'attacker', email: 'evil@example.com' }) },
      deps
    );
    expect(result).toEqual({ status: 200, body: { url: 'https://checkout.stripe.com/c/pay/cs_test' } });
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({
      mode: 'subscription',
      client_reference_id: USER_ID,
      line_items: [{ price: 'price_test_pro', quantity: 1 }],
      success_url: 'https://staging.example.com/settings?upgrade=success',
      cancel_url: 'https://staging.example.com/settings?upgrade=canceled',
      customer_email: 'ana@example.com',
    });
    expect(created[0]).not.toHaveProperty('customer');
  });

  it('reuses an existing Stripe customer instead of creating another', async () => {
    const { deps, created } = build({
      snapshot: {
        snapshot: { plan: 'free', status: 'active', stripeCustomerId: 'cus_existing', updatedAt: null, currentPeriodEnd: null },
        error: null,
      },
    });
    await createProCheckout({ request: request() }, deps);
    expect(created[0]).toMatchObject({ customer: 'cus_existing' });
    expect(created[0]).not.toHaveProperty('customer_email');
  });

  it('409 and no Stripe session when the user is already Pro', async () => {
    const { deps, created } = build({
      snapshot: {
        snapshot: { plan: 'pro', status: 'active', stripeCustomerId: 'cus_1', updatedAt: null, currentPeriodEnd: null },
        error: null,
      },
    });
    const result = await createProCheckout({ request: request() }, deps);
    expect(result.status).toBe(409);
    expect(created).toHaveLength(0);
  });

  it('409 and no Stripe session for a Pro user in past_due inside the grace period', async () => {
    const updatedAt = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
    const { deps, created } = build({
      snapshot: {
        snapshot: { plan: 'pro', status: 'past_due', stripeCustomerId: 'cus_1', updatedAt, currentPeriodEnd: null },
        error: null,
      },
    });
    const result = await createProCheckout({ request: request() }, deps);
    expect(result.status).toBe(409);
    expect(result.body.error).toContain('Ya tienes el plan Pro');
    expect(created).toHaveLength(0);
  });

  it('allows checkout once the past_due grace has expired', async () => {
    const updatedAt = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString();
    const { deps, created } = build({
      snapshot: {
        snapshot: { plan: 'pro', status: 'past_due', stripeCustomerId: 'cus_1', updatedAt, currentPeriodEnd: null },
        error: null,
      },
    });
    const result = await createProCheckout({ request: request() }, deps);
    expect(result.status).toBe(200);
    expect(created).toHaveLength(1);
  });

  it('500 when the subscription lookup fails', async () => {
    const { deps, created } = build({ snapshot: { snapshot: null, error: new Error('db') } });
    const result = await createProCheckout({ request: request() }, deps);
    expect(result.status).toBe(500);
    expect(created).toHaveLength(0);
  });

  it('500 when Stripe returns no url', async () => {
    const { deps } = build({ url: null });
    const result = await createProCheckout({ request: request() }, deps);
    expect(result.status).toBe(500);
  });
});
