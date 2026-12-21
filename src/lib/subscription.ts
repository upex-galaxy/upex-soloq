import type { Subscription } from '@/lib/types';

export const PRO_PRICE_LABEL = '$9.99 USD';
export const PRO_PRICE_INTERVAL_LABEL = 'al mes';

type SubscriptionAccess = Pick<Subscription, 'plan' | 'status'>;

export function hasProAccess(subscription: SubscriptionAccess | null | undefined): boolean {
  return subscription?.plan === 'pro' && subscription?.status === 'active';
}
