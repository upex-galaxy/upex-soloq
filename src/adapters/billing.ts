import Stripe from 'stripe';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';
import { createAdmin } from '@/platform/supabase/admin';

export type ApplyCheckoutOutcome =
  | 'applied'
  | 'duplicate'
  | 'stale'
  | 'noop'
  | 'already_pro'
  | 'no_user';

export interface ApplyCheckoutInput {
  eventId: string;
  eventType: string;
  eventCreated: string;
  userId: string;
  customerId: string;
  subscriptionId: string;
  periodStart: string;
  periodEnd: string;
}

export interface SubscriptionSnapshot {
  plan: Database['public']['Enums']['subscription_plan'] | null;
  status: Database['public']['Enums']['subscription_status'] | null;
  stripeCustomerId: string | null;
  updatedAt: string | null;
  currentPeriodEnd: string | null;
}

export function readStripeEnv(name: 'STRIPE_SECRET_KEY' | 'STRIPE_WEBHOOK_SECRET' | 'STRIPE_PRO_PRICE_ID') {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is required for billing operations.`);
  }
  return value;
}

export function createStripeClient(): Stripe {
  return new Stripe(readStripeEnv('STRIPE_SECRET_KEY'));
}

export async function findSubscriptionSnapshot(input: {
  supabase: SupabaseClient<Database>;
  userId: string;
}): Promise<{ snapshot: SubscriptionSnapshot | null; error: unknown }> {
  const { data, error } = await input.supabase
    .from('subscription')
    .select('plan, status, stripe_customer_id, updated_at, current_period_end')
    .eq('user_id', input.userId)
    .maybeSingle();

  if (error) return { snapshot: null, error };
  if (!data) return { snapshot: null, error: null };

  return {
    snapshot: {
      plan: data.plan,
      status: data.status,
      stripeCustomerId: data.stripe_customer_id,
      updatedAt: data.updated_at,
      currentPeriodEnd: data.current_period_end,
    },
    error: null,
  };
}

export async function applyCheckoutCompleted(
  input: ApplyCheckoutInput
): Promise<{ outcome: ApplyCheckoutOutcome | null; error: unknown }> {
  const admin = createAdmin();
  const { data, error } = await admin.rpc('apply_checkout_completed', {
    p_event_id: input.eventId,
    p_event_type: input.eventType,
    p_event_created: input.eventCreated,
    p_user_id: input.userId,
    p_customer_id: input.customerId,
    p_subscription_id: input.subscriptionId,
    p_period_start: input.periodStart,
    p_period_end: input.periodEnd,
  });

  if (error) return { outcome: null, error };
  return { outcome: data as ApplyCheckoutOutcome, error: null };
}
