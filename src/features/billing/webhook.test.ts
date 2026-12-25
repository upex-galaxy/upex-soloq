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
  current?: Record<string, unknown>;
  retrieveFails?: boolean;
  retrieved?: string[];
  subscriptionOutcome?: ApplySubscriptionOutcome | null;
  subscriptionError?: unknown;
} = {}) {
  const applied: ApplyCheckoutInput[] = [];
  const updates: ApplySubscriptionInput[] = [];
  const deps: WebhookDeps = {
    stripe: {
      webhooks: stripe.webhooks,
      subscriptions: {
        retrieve: async (id: string) => {
          options.retrieved?.push(id);
          if (options.retrieveFails) throw new Error('stripe down');
          return {
            id: 'sub_1',
            customer: 'cus_1',
            status: options.subscriptionStatus ?? 'active',
            cancel_at_period_end: false,
            cancel_at: null,
            metadata: { user_id: USER_ID },
            items: { data: [{ current_period_start: 1_800_000_000, current_period_end: 1_802_592_000 }] },
            ...options.current,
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
  it('checkout.session.expired is a safe no-op', async () => {
    const { deps, applied, updates } = build();
    const result = await handleStripeWebhook(
      { request: await signedRequest(sessionEvent({}, 'checkout.session.expired')) },
      deps
    );
    expect(result.status).toBe(200);
    expect(applied).toHaveLength(0);
    expect(updates).toHaveLength(0);
  });
});

function subscriptionEvent(
  overrides: Record<string, unknown> = {},
  meta: { type?: string; created?: number; id?: string } = {}
) {
  const { type = 'customer.subscription.updated', created = 1_800_000_500, id = 'evt_sub_1' } = meta;
  return {
    id,
    object: 'event',
    type,
    created,
    data: {
      object: {
        id: 'sub_1',
        object: 'subscription',
        customer: 'cus_1',
        status: 'active',
        ...overrides,
      },
    },
  };
}

function invoiceEvent(
  type: 'invoice.payment_failed' | 'invoice.paid',
  overrides: Record<string, unknown> = {}
) {
  return {
    id: `evt_${type}`,
    object: 'event',
    type,
    created: 1_800_000_500,
    data: {
      object: {
        id: 'in_1',
        object: 'invoice',
        customer: 'cus_1',
        parent: { type: 'subscription_details', subscription_details: { subscription: 'sub_1' } },
        ...overrides,
      },
    },
  };
}

const iso = (seconds: number) => new Date(seconds * 1000).toISOString();
const handle = async (event: unknown, deps: WebhookDeps) =>
  handleStripeWebhook({ request: await signedRequest(event) }, deps);

describe('handleStripeWebhook subscription changes', () => {
  it('re-reads the subscription from Stripe and applies that state, not the event payload', async () => {
    const retrieved: string[] = [];
    const { deps, updates } = build({ current: { cancel_at_period_end: true }, retrieved });
    const result = await handle(subscriptionEvent({ status: 'canceled', cancel_at_period_end: false }), deps);
    expect(result).toEqual({ status: 200, body: { received: true, outcome: 'applied' } });
    expect(retrieved).toEqual(['sub_1']);
    expect(updates).toEqual([
      {
        eventId: 'evt_sub_1',
        eventType: 'customer.subscription.updated',
        eventCreated: iso(1_800_000_500),
        subscriptionId: 'sub_1',
        customerId: 'cus_1',
        status: 'active',
        cancelAtPeriodEnd: true,
        cancelAt: null,
        periodStart: iso(1_800_000_000),
        periodEnd: iso(1_802_592_000),
      },
    ]);
  });

  it('records a cancel_at date', async () => {
    const { deps, updates } = build({ current: { cancel_at: 1_802_592_000 } });
    await handle(subscriptionEvent(), deps);
    expect(updates[0]).toMatchObject({ status: 'active', cancelAt: iso(1_802_592_000) });
  });

  it('reverses the scheduled cancellation when the user reactivates', async () => {
    const { deps, updates } = build();
    await handle(subscriptionEvent(), deps);
    expect(updates[0]).toMatchObject({ status: 'active', cancelAtPeriodEnd: false, cancelAt: null });
  });

  it.each([
    ['active', 'active'],
    ['trialing', 'active'],
    ['past_due', 'past_due'],
    ['incomplete', 'incomplete'],
    ['canceled', 'canceled'],
    ['unpaid', 'canceled'],
    ['incomplete_expired', 'canceled'],
    ['paused', 'canceled'],
  ] as const)('maps the Stripe status %s to %s', async (stripeStatus, expected) => {
    const { deps, updates } = build({ subscriptionStatus: stripeStatus });
    await handle(subscriptionEvent(), deps);
    expect(updates[0]?.status).toBe(expected);
  });

  it('applies canceled on customer.subscription.deleted', async () => {
    const { deps, updates } = build({ subscriptionStatus: 'canceled' });
    await handle(subscriptionEvent({ status: 'canceled' }, { type: 'customer.subscription.deleted' }), deps);
    expect(updates[0]).toMatchObject({ status: 'canceled', eventType: 'customer.subscription.deleted' });
  });

  it('answers 200 for a duplicate event so Stripe stops retrying', async () => {
    const { deps } = build({ subscriptionOutcome: 'duplicate' });
    const result = await handle(subscriptionEvent(), deps);
    expect(result).toEqual({ status: 200, body: { received: true, outcome: 'duplicate' } });
  });

  it('answers 500 for one of our subscriptions that is not recorded yet, so Stripe retries', async () => {
    const { deps } = build({ subscriptionOutcome: 'unknown_subscription' });
    const result = await handle(subscriptionEvent(), deps);
    expect(result.status).toBe(500);
  });

  it('answers 200 for a subscription that does not belong to SoloQ', async () => {
    const { deps } = build({ subscriptionOutcome: 'unknown_subscription', current: { metadata: {} } });
    const result = await handle(subscriptionEvent(), deps);
    expect(result).toEqual({ status: 200, body: { received: true, outcome: 'ignored' } });
  });

  it('answers 500 when the update cannot be persisted', async () => {
    const { deps } = build({ subscriptionOutcome: null, subscriptionError: new Error('db') });
    const result = await handle(subscriptionEvent(), deps);
    expect(result.status).toBe(500);
  });

  it('answers 500 and writes nothing when Stripe cannot be read, so Stripe retries', async () => {
    const { deps, updates } = build({ retrieveFails: true });
    const result = await handle(subscriptionEvent(), deps);
    expect(result.status).toBe(500);
    expect(updates).toHaveLength(0);
  });

  it('does not apply an event whose customer differs from the one Stripe reports', async () => {
    const { deps, updates } = build({ current: { customer: 'cus_other' } });
    const result = await handle(subscriptionEvent(), deps);
    expect(result.body.outcome).toBe('ignored');
    expect(updates).toHaveLength(0);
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

describe('handleStripeWebhook invoice events', () => {
  it('invoice.payment_failed applies past_due with the event time as grace candidate', async () => {
    const retrieved: string[] = [];
    const { deps, updates } = build({ subscriptionStatus: 'past_due', retrieved });
    const result = await handle(invoiceEvent('invoice.payment_failed'), deps);
    expect(result.status).toBe(200);
    expect(retrieved).toEqual(['sub_1']);
    expect(updates[0]).toMatchObject({
      eventType: 'invoice.payment_failed',
      eventCreated: iso(1_800_000_500),
      subscriptionId: 'sub_1',
      customerId: 'cus_1',
      status: 'past_due',
    });
  });

  it('invoice.payment_failed does not apply active when Stripe still reports the subscription active', async () => {
    const { deps, updates } = build({ subscriptionStatus: 'active' });
    const result = await handle(invoiceEvent('invoice.payment_failed'), deps);
    expect(result.body.outcome).toBe('ignored');
    expect(updates).toHaveLength(0);
  });

  it('invoice.paid applies active when Stripe reports the subscription active', async () => {
    const { deps, updates } = build({ subscriptionStatus: 'active' });
    await handle(invoiceEvent('invoice.paid'), deps);
    expect(updates[0]).toMatchObject({ eventType: 'invoice.paid', status: 'active', subscriptionId: 'sub_1' });
  });

  it.each(['past_due', 'canceled', 'unpaid', 'incomplete'])(
    'invoice.paid never applies active while Stripe reports %s',
    async (stripeStatus) => {
      const { deps, updates } = build({ subscriptionStatus: stripeStatus });
      const result = await handle(invoiceEvent('invoice.paid'), deps);
      expect(result.body.outcome).toBe('ignored');
      expect(updates).toHaveLength(0);
    }
  );

  it.each(['invoice.payment_failed', 'invoice.paid'] as const)(
    '%s without a subscription is ignored without reading Stripe',
    async (type) => {
      const retrieved: string[] = [];
      const { deps, updates } = build({ retrieved });
      const result = await handle(invoiceEvent(type, { parent: null }), deps);
      expect(result.body.outcome).toBe('ignored');
      expect(retrieved).toHaveLength(0);
      expect(updates).toHaveLength(0);
    }
  );
});
