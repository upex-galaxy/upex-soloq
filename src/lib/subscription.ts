import type { Subscription } from '@/lib/types';

export const PRO_PRICE_LABEL = '$9.99 USD';
export const PRO_PRICE_INTERVAL_LABEL = 'al mes';
export const PAST_DUE_GRACE_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

export type SubscriptionAccess = Pick<
  Subscription,
  'plan' | 'status' | 'updated_at' | 'current_period_end' | 'cancel_at_period_end' | 'cancel_at' | 'past_due_since'
>;

export type SubscriptionViewKind =
  | 'free'
  | 'active'
  | 'ending'
  | 'past_due_grace'
  | 'past_due_expired';

export interface SubscriptionView {
  kind: SubscriptionViewKind;
  hasAccess: boolean;
  endsAt: string | null;
  nextBillingAt: string | null;
  graceEndsAt: string | null;
  canReactivate: boolean;
  canManageBilling: boolean;
  canUpgrade: boolean;
}

function parseTime(value: string | null | undefined): number | null {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
}

function cancelPending(subscription: SubscriptionAccess): boolean {
  return Boolean(subscription.cancel_at_period_end) || Boolean(subscription.cancel_at);
}

function accessEnd(subscription: SubscriptionAccess): string | null {
  return subscription.cancel_at ?? subscription.current_period_end ?? null;
}

function graceStart(subscription: SubscriptionAccess): number | null {
  return parseTime(subscription.past_due_since) ?? parseTime(subscription.updated_at);
}

function graceEndTime(subscription: SubscriptionAccess): number | null {
  const start = graceStart(subscription);
  return start === null ? null : start + PAST_DUE_GRACE_DAYS * DAY_MS;
}

export function hasProAccess(
  subscription: SubscriptionAccess | null | undefined,
  now: Date = new Date()
): boolean {
  if (subscription?.plan !== 'pro') return false;

  if (subscription.status === 'active') {
    if (!cancelPending(subscription)) return true;
    const end = parseTime(accessEnd(subscription));
    return end !== null && now.getTime() < end;
  }

  if (subscription.status === 'past_due') {
    const end = graceEndTime(subscription);
    return end !== null && now.getTime() < end;
  }

  return false;
}

export function getSubscriptionView(
  subscription: SubscriptionAccess | null | undefined,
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
    canUpgrade: true,
  };

  if (subscription?.plan !== 'pro') return base;

  const hasAccess = hasProAccess(subscription, now);
  const periodEnd = subscription.current_period_end;

  if (subscription.status === 'past_due') {
    const graceEnd = graceEndTime(subscription);
    return {
      ...base,
      kind: hasAccess ? 'past_due_grace' : 'past_due_expired',
      hasAccess,
      graceEndsAt: graceEnd === null ? null : new Date(graceEnd).toISOString(),
      nextBillingAt: periodEnd,
      canManageBilling: true,
      canUpgrade: false,
    };
  }

  if (subscription.status === 'active') {
    if (cancelPending(subscription)) {
      if (!hasAccess) return base;
      return {
        ...base,
        kind: 'ending',
        hasAccess,
        endsAt: accessEnd(subscription),
        canReactivate: true,
        canManageBilling: true,
        canUpgrade: false,
      };
    }
    return {
      ...base,
      kind: 'active',
      hasAccess,
      nextBillingAt: periodEnd,
      canManageBilling: true,
      canUpgrade: false,
    };
  }

  return base;
}

export type CheckoutBlock =
  | { reason: 'ending'; endsAt: string }
  | { reason: 'active' }
  | { reason: 'past_due' };

export function getCheckoutBlock(
  subscription: SubscriptionAccess | null | undefined,
  now: Date = new Date()
): CheckoutBlock | null {
  const view = getSubscriptionView(subscription, now);
  if (view.canUpgrade) return null;
  if (view.kind === 'ending' && view.endsAt) return { reason: 'ending', endsAt: view.endsAt };
  if (view.kind === 'active') return { reason: 'active' };
  return { reason: 'past_due' };
}
