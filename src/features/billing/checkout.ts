import type Stripe from 'stripe';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';
import { createServerFromRequest } from '@/platform/supabase/server';
import {
  createStripeClient,
  findSubscriptionSnapshot,
  readStripeEnv,
  snapshotToAccess,
  type SubscriptionSnapshot,
} from '@/adapters/billing';
import { getCheckoutBlock } from '@/lib/subscription';

export interface CheckoutResponse {
  url?: string;
  error?: string;
  endsAt?: string;
}

function formatEndDate(value: string): string {
  return new Date(value).toLocaleDateString('es', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function blockedResponse(block: NonNullable<ReturnType<typeof getCheckoutBlock>>): CheckoutResponse {
  if (block.reason === 'ending') {
    return {
      error: `Ya tienes Pro hasta el ${formatEndDate(block.endsAt)}. Reactívalo desde la página de tu suscripción.`,
      endsAt: block.endsAt,
    };
  }
  if (block.reason === 'past_due') {
    return {
      error: 'Ya tienes una suscripción Pro. Actualiza tu método de pago desde la página de tu suscripción.',
    };
  }
  return { error: 'Ya tienes el plan Pro.' };
}

export interface BillingFeatureResult<T> {
  status: number;
  body: T;
}

export interface CheckoutDeps {
  getSupabase: (request: Request) => Promise<SupabaseClient<Database>>;
  findSnapshot: (input: {
    supabase: SupabaseClient<Database>;
    userId: string;
  }) => Promise<{ snapshot: SubscriptionSnapshot | null; error: unknown }>;
  stripe: Pick<Stripe, 'checkout'>;
  priceId: string;
}

function defaultDeps(): CheckoutDeps {
  return {
    getSupabase: createServerFromRequest as CheckoutDeps['getSupabase'],
    findSnapshot: findSubscriptionSnapshot,
    stripe: createStripeClient(),
    priceId: readStripeEnv('STRIPE_PRO_PRICE_ID'),
  };
}

export async function createProCheckout(
  input: { request: Request },
  deps?: CheckoutDeps
): Promise<BillingFeatureResult<CheckoutResponse>> {
  try {
    const getSupabase = deps?.getSupabase ?? (createServerFromRequest as CheckoutDeps['getSupabase']);
    const supabase = await getSupabase(input.request);
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { status: 401, body: { error: 'No autorizado' } };
    }

    const resolved = deps ?? defaultDeps();
    const { snapshot, error: snapshotError } = await resolved.findSnapshot({
      supabase,
      userId: user.id,
    });

    if (snapshotError) {
      console.error('Error reading subscription for checkout:', snapshotError);
      return { status: 500, body: { error: 'No pudimos iniciar el pago. Intenta de nuevo.' } };
    }

    const block = snapshot ? getCheckoutBlock(snapshotToAccess(snapshot)) : null;
    if (block) {
      return { status: 409, body: blockedResponse(block) };
    }

    const origin = new URL(input.request.url).origin;
    const session = await resolved.stripe.checkout.sessions.create({
      mode: 'subscription',
      line_items: [{ price: resolved.priceId, quantity: 1 }],
      client_reference_id: user.id,
      metadata: { user_id: user.id },
      subscription_data: { metadata: { user_id: user.id } },
      success_url: `${origin}/settings?upgrade=success`,
      cancel_url: `${origin}/settings?upgrade=canceled`,
      ...(snapshot?.stripeCustomerId
        ? { customer: snapshot.stripeCustomerId }
        : user.email
          ? { customer_email: user.email }
          : {}),
    });

    if (!session.url) {
      console.error('Stripe checkout session created without a url');
      return { status: 500, body: { error: 'No pudimos iniciar el pago. Intenta de nuevo.' } };
    }

    return { status: 200, body: { url: session.url } };
  } catch (error) {
    console.error('Unexpected error in POST /api/billing/checkout:', error);
    return { status: 500, body: { error: 'No pudimos iniciar el pago. Intenta de nuevo.' } };
  }
}
