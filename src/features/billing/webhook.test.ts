import { describe, expect, it } from 'bun:test';
import Stripe from 'stripe';
import type {
  ApplyCheckoutInput,
  ApplyCheckoutOutcome,
  ApplySubscriptionInput,
  ApplySubscriptionOutcome,
} from '@/adapters/billing';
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
  subscriptionOutcome?: ApplySubscriptionOutcome | null;
  subscriptionError?: unknown;
} = {}) {
  const applied: ApplyCheckoutInput[] = [];
  const updates: ApplySubscriptionInput[] = [];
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
    applySubscription: async (input) => {
      updates.push(input);
      return {
        outcome: options.subscriptionOutcome === undefined ? 'applied' : options.subscriptionOutcome,
        error: options.subscriptionError ?? null,
      };
    },
  };
  return { deps, applied, updates };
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
  it.each(['checkout.session.expired', 'invoice.paid', 'invoice.payment_failed'])(
    '%s is a safe no-op',
    async (type) => {
      const { deps, applied, updates } = build();
      const result = await handleStripeWebhook({ request: await signedRequest(sessionEvent({}, type)) }, deps);
      expect(result.status).toBe(200);
      expect(applied).toHaveLength(0);
      expect(updates).toHaveLength(0);
    }
  );
});

function subscriptionEvent(
  overrides: Record<string, unknown> = {},
  meta: { type?: string; created?: number } = {}
) {
  const { type = 'customer.subscription.updated', created = 1_800_000_500 } = meta;
  return {
    id: 'evt_sub_1',
    object: 'event',
    type,
    created,
    data: {
      object: {
        id: 'sub_1',
        object: 'subscription',
        customer: 'cus_1',
        status: 'active',
        cancel_at_period_end: false,
        cancel_at: null,
        ended_at: null,
        metadata: { user_id: USER_ID },
        items: { data: [{ current_period_start: 1_800_000_000, current_period_end: 1_802_592_000 }] },
        ...overrides,
      },
    },
  };
}

const iso = (seconds: number) => new Date(seconds * 1000).toISOString();

describe('handleStripeWebhook subscription changes', () => {
  it('records a cancellation scheduled at period end and keeps the active status', async () => {
    const { deps, updates } = build();
    const result = await handleStripeWebhook(
      { request: await signedRequest(subscriptionEvent({ cancel_at_period_end: true })) },
      deps
    );
    expect(result).toEqual({ status: 200, body: { received: true, outcome: 'applied' } });
    expect(updates).toEqual([
      {
        eventId: 'evt_sub_1',
        eventType: 'customer.subscription.updated',
        eventCreated: iso(1_800_000_500),
        subscriptionId: 'sub_1',
        customerId: 'cus_1',
        status: 'active',
        cancelAtPeriodEnd: true,
        periodStart: iso(1_800_000_000),
        periodEnd: iso(1_802_592_000),
      },
    ]);
  });

  it('treats a cancel_at date as a scheduled cancellation', async () => {
    const { deps, updates } = build();
    await handleStripeWebhook(
      { request: await signedRequest(subscriptionEvent({ cancel_at: 1_802_592_000 })) },
      deps
    );
    expect(updates[0]?.cancelAtPeriodEnd).toBe(true);
  });

  it('reverses the scheduled cancellation when the user reactivates', async () => {
    const { deps, updates } = build();
    await handleStripeWebhook({ request: await signedRequest(subscriptionEvent()) }, deps);
    expect(updates[0]).toMatchObject({ status: 'active', cancelAtPeriodEnd: false });
  });

  it('maps past_due to past_due and trialing to active', async () => {
    const pastDue = build();
    await handleStripeWebhook(
      { request: await signedRequest(subscriptionEvent({ status: 'past_due' })) },
      pastDue.deps
    );
    expect(pastDue.updates[0]?.status).toBe('past_due');

    const trialing = build();
    await handleStripeWebhook(
      { request: await signedRequest(subscriptionEvent({ status: 'trialing' })) },
      trialing.deps
    );
    expect(trialing.updates[0]?.status).toBe('active');
  });

  it('cancels with access until the end date the subscription ended at', async () => {
    const { deps, updates } = build();
    await handleStripeWebhook(
      {
        request: await signedRequest(
          subscriptionEvent({ status: 'canceled', ended_at: 1_802_592_000 }, { type: 'customer.subscription.deleted' })
        ),
      },
      deps
    );
    expect(updates[0]).toMatchObject({ status: 'canceled', periodEnd: iso(1_802_592_000) });
  });

  it('ends access immediately when the subscription is canceled with no ended_at', async () => {
    const { deps, updates } = build();
    await handleStripeWebhook(
      {
        request: await signedRequest(
          subscriptionEvent({ status: 'canceled' }, { type: 'customer.subscription.deleted', created: 1_800_000_900 })
        ),
      },
      deps
    );
    expect(updates[0]).toMatchObject({ status: 'canceled', periodEnd: iso(1_800_000_900) });
  });

  it('ends access immediately for an unpaid subscription', async () => {
    const { deps, updates } = build();
    await handleStripeWebhook(
      { request: await signedRequest(subscriptionEvent({ status: 'unpaid' })) },
      deps
    );
    expect(updates[0]).toMatchObject({ status: 'canceled', periodEnd: iso(1_800_000_500) });
  });

  it('ignores incomplete subscriptions without writing', async () => {
    const { deps, updates } = build();
    const result = await handleStripeWebhook(
      { request: await signedRequest(subscriptionEvent({ status: 'incomplete' })) },
      deps
    );
    expect(result.body.outcome).toBe('ignored');
    expect(updates).toHaveLength(0);
  });

  it('answers 200 for a duplicate or stale event so Stripe stops retrying', async () => {
    for (const outcome of ['duplicate', 'stale'] as const) {
      const { deps } = build({ subscriptionOutcome: outcome });
      const result = await handleStripeWebhook({ request: await signedRequest(subscriptionEvent()) }, deps);
      expect(result).toEqual({ status: 200, body: { received: true, outcome } });
    }
  });

  it('answers 500 for one of our subscriptions that is not recorded yet, so Stripe retries', async () => {
    const { deps } = build({ subscriptionOutcome: 'unknown_subscription' });
    const result = await handleStripeWebhook({ request: await signedRequest(subscriptionEvent()) }, deps);
    expect(result.status).toBe(500);
  });

  it('answers 200 for a subscription that does not belong to SoloQ', async () => {
    const { deps } = build({ subscriptionOutcome: 'unknown_subscription' });
    const result = await handleStripeWebhook(
      { request: await signedRequest(subscriptionEvent({ metadata: {} })) },
      deps
    );
    expect(result).toEqual({ status: 200, body: { received: true, outcome: 'ignored' } });
  });

  it('answers 500 when the update cannot be persisted', async () => {
    const { deps } = build({ subscriptionOutcome: null, subscriptionError: new Error('db') });
    const result = await handleStripeWebhook({ request: await signedRequest(subscriptionEvent()) }, deps);
    expect(result.status).toBe(500);
  });

  it('rejects a subscription event with a bad signature without writing', async () => {
    const { deps, updates } = build();
    const result = await handleStripeWebhook(
      { request: await signedRequest(subscriptionEvent(), 'whsec_other') },
      deps
    );
    expect(result.status).toBe(400);
    expect(updates).toHaveLength(0);
  });
});
