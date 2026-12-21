import { describe, expect, it } from 'bun:test';
import Stripe from 'stripe';
import type { ApplyCheckoutInput, ApplyCheckoutOutcome } from '@/adapters/billing';
import { handleStripeWebhook, type WebhookDeps } from './webhook';

const SECRET = 'whsec_unit_test_secret';
const USER_ID = '22222222-2222-4222-8222-222222222222';
const stripe = new Stripe('sk_test_unit');

function sessionEvent(overrides: Record<string, unknown> = {}, type = 'checkout.session.completed') {
  return {
    id: 'evt_1',
    object: 'event',
    type,
    created: 1_800_000_000,
    data: {
      object: {
        id: 'cs_test_1',
        object: 'checkout.session',
        mode: 'subscription',
        payment_status: 'paid',
        client_reference_id: USER_ID,
        customer: 'cus_1',
        subscription: 'sub_1',
        ...overrides,
      },
    },
  };
}

async function signedRequest(payload: unknown, secret = SECRET): Promise<Request> {
  const body = JSON.stringify(payload);
  const header = await stripe.webhooks.generateTestHeaderStringAsync({ payload: body, secret });
  return new Request('https://staging.example.com/api/webhooks/stripe', {
    method: 'POST',
    headers: { 'stripe-signature': header },
    body,
  });
}

function build(options: {
  outcome?: ApplyCheckoutOutcome | null;
  applyError?: unknown;
  subscriptionStatus?: string;
  retrieveFails?: boolean;
} = {}) {
  const applied: ApplyCheckoutInput[] = [];
  const deps: WebhookDeps = {
    stripe: {
      webhooks: stripe.webhooks,
      subscriptions: {
        retrieve: async () => {
          if (options.retrieveFails) throw new Error('stripe down');
          return {
            status: options.subscriptionStatus ?? 'active',
            items: { data: [{ current_period_start: 1_800_000_000, current_period_end: 1_802_592_000 }] },
          };
        },
      } as never,
    },
    webhookSecret: SECRET,
    applyCheckout: async (input) => {
      applied.push(input);
      return {
        outcome: options.outcome === undefined ? 'applied' : options.outcome,
        error: options.applyError ?? null,
      };
    },
  };
  return { deps, applied };
}

describe('handleStripeWebhook signature', () => {
  it('400 and no write when the Stripe-Signature header is missing', async () => {
    const { deps, applied } = build();
    const request = new Request('https://x.test/api/webhooks/stripe', {
      method: 'POST',
      body: JSON.stringify(sessionEvent()),
    });
    const result = await handleStripeWebhook({ request }, deps);
    expect(result.status).toBe(400);
    expect(applied).toHaveLength(0);
  });

  it('400 and no write when the signature does not match the secret', async () => {
    const { deps, applied } = build();
    const result = await handleStripeWebhook(
      { request: await signedRequest(sessionEvent(), 'whsec_other') },
      deps
    );
    expect(result.status).toBe(400);
    expect(applied).toHaveLength(0);
  });

  it('400 when the payload was tampered after signing', async () => {
    const { deps, applied } = build();
    const original = await signedRequest(sessionEvent());
    const tampered = new Request(original.url, {
      method: 'POST',
      headers: original.headers,
      body: JSON.stringify(sessionEvent({ client_reference_id: '33333333-3333-4333-8333-333333333333' })),
    });
    const result = await handleStripeWebhook({ request: tampered }, deps);
    expect(result.status).toBe(400);
    expect(applied).toHaveLength(0);
  });
});

describe('handleStripeWebhook checkout.session.completed', () => {
  it('applies the upgrade to the user carried by client_reference_id', async () => {
    const { deps, applied } = build();
    const result = await handleStripeWebhook({ request: await signedRequest(sessionEvent()) }, deps);
    expect(result).toEqual({ status: 200, body: { received: true, outcome: 'applied' } });
    expect(applied).toEqual([
      {
        eventId: 'evt_1',
        eventType: 'checkout.session.completed',
        eventCreated: new Date(1_800_000_000 * 1000).toISOString(),
        userId: USER_ID,
        customerId: 'cus_1',
        subscriptionId: 'sub_1',
        periodStart: new Date(1_800_000_000 * 1000).toISOString(),
        periodEnd: new Date(1_802_592_000 * 1000).toISOString(),
      },
    ]);
  });

  it.each(['duplicate', 'stale', 'noop', 'already_pro', 'no_user'] as const)(
    '200 when the database reports %s',
    async (outcome) => {
      const { deps } = build({ outcome });
      const result = await handleStripeWebhook({ request: await signedRequest(sessionEvent()) }, deps);
      expect(result).toEqual({ status: 200, body: { received: true, outcome } });
    }
  );

  it('500 when the database write fails so Stripe retries', async () => {
    const { deps } = build({ outcome: null, applyError: new Error('write failed') });
    const result = await handleStripeWebhook({ request: await signedRequest(sessionEvent()) }, deps);
    expect(result.status).toBe(500);
  });

  it('500 when the subscription cannot be retrieved from Stripe', async () => {
    const { deps, applied } = build({ retrieveFails: true });
    const result = await handleStripeWebhook({ request: await signedRequest(sessionEvent()) }, deps);
    expect(result.status).toBe(500);
    expect(applied).toHaveLength(0);
  });

  it('200 and no write when client_reference_id is missing or not a uuid', async () => {
    for (const client_reference_id of [null, 'not-a-uuid']) {
      const { deps, applied } = build();
      const result = await handleStripeWebhook(
        { request: await signedRequest(sessionEvent({ client_reference_id })) },
        deps
      );
      expect(result.status).toBe(200);
      expect(applied).toHaveLength(0);
    }
  });

  it('200 and no write when the Stripe subscription is not active', async () => {
    const { deps, applied } = build({ subscriptionStatus: 'incomplete' });
    const result = await handleStripeWebhook({ request: await signedRequest(sessionEvent()) }, deps);
    expect(result.status).toBe(200);
    expect(applied).toHaveLength(0);
  });

  it('200 and no write when the session is unpaid', async () => {
    const { deps, applied } = build();
    const result = await handleStripeWebhook(
      { request: await signedRequest(sessionEvent({ payment_status: 'unpaid' })) },
      deps
    );
    expect(result.status).toBe(200);
    expect(applied).toHaveLength(0);
  });
});

describe('handleStripeWebhook other events', () => {
  it.each([
    'checkout.session.expired',
    'invoice.paid',
    'invoice.payment_failed',
    'customer.subscription.updated',
    'customer.subscription.deleted',
  ])('%s is a safe no-op', async (type) => {
    const { deps, applied } = build();
    const result = await handleStripeWebhook({ request: await signedRequest(sessionEvent({}, type)) }, deps);
    expect(result.status).toBe(200);
    expect(applied).toHaveLength(0);
  });
});
