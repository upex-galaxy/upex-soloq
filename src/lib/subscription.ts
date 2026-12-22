import type { Subscription } from '@/lib/types';

export const PRO_PRICE_LABEL = '$9.99 USD';
export const PRO_PRICE_INTERVAL_LABEL = 'al mes';
export const PAST_DUE_GRACE_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

type SubscriptionAccess = Pick<Subscription, 'plan' | 'status' | 'updated_at' | 'current_period_end'>;

export function hasProAccess(
  subscription: SubscriptionAccess | null | undefined,
  now: Date = new Date()
): boolean {
  if (subscription?.plan !== 'pro') return false;

  if (subscription.status === 'active') return true;

  if (subscription.status === 'past_due') {
    if (!subscription.updated_at) return false;
    const graceStart = Date.parse(subscription.updated_at);
    return !Number.isNaN(graceStart) && now.getTime() < graceStart + PAST_DUE_GRACE_DAYS * DAY_MS;
  }

  if (subscription.status === 'canceled') {
    if (!subscription.current_period_end) return false;
    const periodEnd = Date.parse(subscription.current_period_end);
    return !Number.isNaN(periodEnd) && now.getTime() < periodEnd;
  }

  return false;
}
