import type { Subscription } from '@/lib/types';

export const PRO_PRICE_LABEL = '$9.99 USD';
export const PRO_PRICE_INTERVAL_LABEL = 'al mes';
export const PAST_DUE_GRACE_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

type SubscriptionAccess = Pick<Subscription, 'plan' | 'status' | 'updated_at' | 'current_period_end'>;
type SubscriptionDetails = SubscriptionAccess & Pick<Subscription, 'cancel_at_period_end'>;

export type SubscriptionViewKind =
  | 'free'
  | 'active'
  | 'ending'
  | 'past_due_grace'
  | 'past_due_expired'
  | 'ended';

export interface SubscriptionView {
  kind: SubscriptionViewKind;
  hasAccess: boolean;
  endsAt: string | null;
  nextBillingAt: string | null;
  graceEndsAt: string | null;
  canReactivate: boolean;
  canManageBilling: boolean;
}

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

function graceEnd(updatedAt: string | null): string | null {
  if (!updatedAt) return null;
  const start = Date.parse(updatedAt);
  return Number.isNaN(start) ? null : new Date(start + PAST_DUE_GRACE_DAYS * DAY_MS).toISOString();
}

export function getSubscriptionView(
  subscription: SubscriptionDetails | null | undefined,
  now: Date = new Date()
): SubscriptionView {
  const base: SubscriptionView = {
    kind: 'free',
    hasAccess: false,
    endsAt: null,
    nextBillingAt: null,
    graceEndsAt: null,
    canReactivate: false,
    canManageBilling: false,
  };

  if (subscription?.plan !== 'pro') return base;

  const hasAccess = hasProAccess(subscription, now);
  const periodEnd = subscription.current_period_end;

  if (subscription.status === 'past_due') {
    return {
      ...base,
      kind: hasAccess ? 'past_due_grace' : 'past_due_expired',
      hasAccess,
      graceEndsAt: graceEnd(subscription.updated_at),
      nextBillingAt: periodEnd,
      canManageBilling: true,
    };
  }

  if (subscription.status === 'canceled') {
    return {
      ...base,
      kind: hasAccess ? 'ending' : 'ended',
      hasAccess,
      endsAt: hasAccess ? periodEnd : null,
      canManageBilling: true,
    };
  }

  if (subscription.status === 'active') {
    if (subscription.cancel_at_period_end) {
      return {
        ...base,
        kind: 'ending',
        hasAccess,
        endsAt: periodEnd,
        canReactivate: true,
        canManageBilling: true,
      };
    }
    return { ...base, kind: 'active', hasAccess, nextBillingAt: periodEnd, canManageBilling: true };
  }

  return base;
}
