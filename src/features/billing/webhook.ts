import type Stripe from 'stripe';
import {
  applyCheckoutCompleted,
  applySubscriptionUpdate,
  createStripeClient,
  readStripeEnv,
  type ApplyCheckoutInput,
  type ApplyCheckoutOutcome,
  type ApplySubscriptionInput,
  type ApplySubscriptionOutcome,
} from '@/adapters/billing';
import type { BillingFeatureResult } from './checkout';

export interface WebhookResponse {
  received?: boolean;
  outcome?: string;
  error?: string;
}

export interface WebhookDeps {
  stripe: {
    webhooks: Pick<Stripe['webhooks'], 'constructEventAsync'>;
    subscriptions: Pick<Stripe['subscriptions'], 'retrieve'>;
  };
  webhookSecret: string;
  applyCheckout: (
    input: ApplyCheckoutInput
  ) => Promise<{ outcome: ApplyCheckoutOutcome | null; error: unknown }>;
  applySubscription: (
    input: ApplySubscriptionInput
  ) => Promise<{ outcome: ApplySubscriptionOutcome | null; error: unknown }>;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function defaultDeps(): WebhookDeps {
  return {
    stripe: createStripeClient(),
    webhookSecret: readStripeEnv('STRIPE_WEBHOOK_SECRET'),
    applyCheckout: applyCheckoutCompleted,
    applySubscription: applySubscriptionUpdate,
  };
}

function idOf(value: string | { id: string } | null | undefined): string | null {
  if (!value) return null;
  return typeof value === 'string' ? value : value.id;
}

function toIso(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toISOString();
}

async function handleCheckoutCompleted(
  event: Stripe.CheckoutSessionCompletedEvent,
  deps: WebhookDeps
): Promise<BillingFeatureResult<WebhookResponse>> {
  const session = event.data.object;
  const userId = session.client_reference_id;
  const customerId = idOf(session.customer);
  const subscriptionId = idOf(session.subscription);

  if (session.mode !== 'subscription' || !customerId || !subscriptionId) {
    return { status: 200, body: { received: true, outcome: 'ignored' } };
  }

  if (!userId || !UUID_PATTERN.test(userId)) {
    console.error(`Stripe event ${event.id} has no valid client_reference_id`);
    return { status: 200, body: { received: true, outcome: 'no_user' } };
  }

  if (session.payment_status === 'unpaid') {
    return { status: 200, body: { received: true, outcome: 'ignored' } };
  }

  const subscription = await deps.stripe.subscriptions.retrieve(subscriptionId);
  if (subscription.status !== 'active' && subscription.status !== 'trialing') {
    return { status: 200, body: { received: true, outcome: 'ignored' } };
  }

  const item = subscription.items.data[0];
  const result = await deps.applyCheckout({
    eventId: event.id,
    eventType: event.type,
    eventCreated: toIso(event.created),
    userId,
    customerId,
    subscriptionId,
    periodStart: toIso(item.current_period_start),
    periodEnd: toIso(item.current_period_end),
  });

  if (result.error || !result.outcome) {
    console.error(`Stripe event ${event.id} could not be persisted:`, result.error);
    return { status: 500, body: { error: 'No se pudo procesar el evento' } };
  }

  if (result.outcome === 'no_user') {
    console.error(`Stripe event ${event.id} matches no SoloQ user`);
  }
  if (result.outcome === 'already_pro') {
    console.error(`Stripe event ${event.id} paid a second subscription for an active Pro user`);
  }

  return { status: 200, body: { received: true, outcome: result.outcome } };
}

type SubscriptionChangeEvent = Stripe.CustomerSubscriptionUpdatedEvent | Stripe.CustomerSubscriptionDeletedEvent;

type MappedState = Pick<ApplySubscriptionInput, 'status' | 'periodStart' | 'periodEnd'> | null;

function mapSubscriptionState(event: SubscriptionChangeEvent): MappedState {
  const subscription = event.data.object;
  const item = subscription.items.data[0];
  const periodStart = item ? toIso(item.current_period_start) : null;
  const periodEnd = item ? toIso(item.current_period_end) : null;
  const closedAt = toIso(subscription.ended_at ?? event.created);

  if (event.type === 'customer.subscription.deleted' || subscription.status === 'canceled') {
    return { status: 'canceled', periodStart, periodEnd: closedAt };
  }

  switch (subscription.status) {
    case 'active':
    case 'trialing':
      return { status: 'active', periodStart, periodEnd };
    case 'past_due':
      return { status: 'past_due', periodStart, periodEnd };
    case 'unpaid':
      return { status: 'canceled', periodStart, periodEnd: toIso(event.created) };
    default:
      return null;
  }
}

async function handleSubscriptionChange(
  event: SubscriptionChangeEvent,
  deps: WebhookDeps
): Promise<BillingFeatureResult<WebhookResponse>> {
  const subscription = event.data.object;
  const state = mapSubscriptionState(event);

  if (!state) {
    return { status: 200, body: { received: true, outcome: 'ignored' } };
  }

  const result = await deps.applySubscription({
    eventId: event.id,
    eventType: event.type,
    eventCreated: toIso(event.created),
    subscriptionId: subscription.id,
    customerId: idOf(subscription.customer),
    cancelAtPeriodEnd: subscription.cancel_at_period_end || subscription.cancel_at !== null,
    ...state,
  });

  if (result.error || !result.outcome) {
    console.error(`Stripe event ${event.id} could not be persisted:`, result.error);
    return { status: 500, body: { error: 'No se pudo procesar el evento' } };
  }

  if (result.outcome === 'unknown_subscription') {
    const ownerId = subscription.metadata?.user_id;
    if (ownerId && UUID_PATTERN.test(ownerId)) {
      console.error(`Stripe event ${event.id} arrived before its checkout was applied, retrying`);
      return { status: 500, body: { error: 'Suscripcion aun no registrada' } };
    }
    return { status: 200, body: { received: true, outcome: 'ignored' } };
  }

  return { status: 200, body: { received: true, outcome: result.outcome } };
}

export async function handleStripeWebhook(
  input: { request: Request },
  deps?: WebhookDeps
): Promise<BillingFeatureResult<WebhookResponse>> {
  const signature = input.request.headers.get('stripe-signature');
  if (!signature) {
    return { status: 400, body: { error: 'Webhook invalido' } };
  }

  let resolved: WebhookDeps;
  try {
    resolved = deps ?? defaultDeps();
  } catch (error) {
    console.error('Stripe webhook is not configured:', error);
    return { status: 500, body: { error: 'Webhook no configurado' } };
  }

  const payload = await input.request.text();

  let event: Stripe.Event;
  try {
    event = await resolved.stripe.webhooks.constructEventAsync(payload, signature, resolved.webhookSecret);
  } catch {
    return { status: 400, body: { error: 'Webhook invalido' } };
  }

  try {
    if (event.type === 'checkout.session.completed') {
      return await handleCheckoutCompleted(event, resolved);
    }
    if (event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.deleted') {
      return await handleSubscriptionChange(event, resolved);
    }
    return { status: 200, body: { received: true, outcome: 'ignored' } };
  } catch (error) {
    console.error(`Stripe event ${event.id} failed:`, error);
    return { status: 500, body: { error: 'No se pudo procesar el evento' } };
  }
}
