import type Stripe from 'stripe';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';
import { createServerFromRequest } from '@/platform/supabase/server';
import {
  createStripeClient,
  findSubscriptionSnapshot,
  snapshotToAccess,
  type SubscriptionSnapshot,
} from '@/adapters/billing';
import { getSubscriptionView } from '@/lib/subscription';
import type { BillingFeatureResult } from './checkout';

export interface PortalResponse {
  url?: string;
  error?: string;
}

export interface PortalDeps {
  getSupabase: (request: Request) => Promise<SupabaseClient<Database>>;
  findSnapshot: (input: {
    supabase: SupabaseClient<Database>;
    userId: string;
  }) => Promise<{ snapshot: SubscriptionSnapshot | null; error: unknown }>;
  stripe: Pick<Stripe, 'billingPortal'>;
}

const PORTAL_ERROR = 'No pudimos abrir el portal de facturación. Inténtalo de nuevo en un momento.';

export async function createBillingPortal(
  input: { request: Request },
  deps?: PortalDeps
): Promise<BillingFeatureResult<PortalResponse>> {
  try {
    const getSupabase = deps?.getSupabase ?? (createServerFromRequest as PortalDeps['getSupabase']);
    const supabase = await getSupabase(input.request);
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { status: 401, body: { error: 'No autorizado' } };
    }

    const findSnapshot = deps?.findSnapshot ?? findSubscriptionSnapshot;
    const { snapshot, error: snapshotError } = await findSnapshot({ supabase, userId: user.id });

    if (snapshotError) {
      console.error('Error reading subscription for the billing portal:', snapshotError);
      return { status: 500, body: { error: PORTAL_ERROR } };
    }

    if (!snapshot || !getSubscriptionView(snapshotToAccess(snapshot)).canManageBilling) {
      return { status: 403, body: { error: 'No tienes una suscripción para administrar.' } };
    }

    if (!snapshot.stripeCustomerId) {
      console.error(`Pro user ${user.id} has no Stripe customer for the billing portal`);
      return { status: 500, body: { error: PORTAL_ERROR } };
    }

    const stripe = deps?.stripe ?? createStripeClient();
    const origin = new URL(input.request.url).origin;
    const session = await stripe.billingPortal.sessions.create({
      customer: snapshot.stripeCustomerId,
      return_url: `${origin}/settings?upgrade=portal`,
    });

    if (!session.url) {
      console.error('Stripe billing portal session created without a url');
      return { status: 500, body: { error: PORTAL_ERROR } };
    }

    return { status: 200, body: { url: session.url } };
  } catch (error) {
    console.error('Unexpected error in POST /api/billing/portal:', error);
    return { status: 500, body: { error: PORTAL_ERROR } };
  }
}
