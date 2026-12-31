import { PRO_PRICE_LABEL, getSubscriptionView, type SubscriptionAccess } from '@/lib/subscription';

export type PlanState = 'loading' | 'unknown' | 'free' | 'pro' | 'payment_pending';

export const REMINDER_DEFAULTS = { enabled: false, frequencyDays: 7, maxReminders: 3 } as const;

export const PRO_TOOLTIP = 'Esta función está disponible con la suscripción Pro';
export const PLAN_UNKNOWN_MESSAGE = 'No pudimos verificar tu plan. Inténtalo de nuevo.';
export const PAYMENT_PENDING_MESSAGE =
  'Tu pago está pendiente, por lo que los recordatorios automáticos están bloqueados. Completa tu pago en';
export const PAYMENT_PENDING_LINK_LABEL = 'Configuración > Suscripción';
export const LOCKED_BANNER = 'Mejora a Pro para desbloquear los recordatorios automáticos';
export const UPGRADE_BUTTON_LABEL = `Mejorar a Pro - ${PRO_PRICE_LABEL}/mes`;
export const SUBSCRIPTION_LINK = '/settings?tab=subscription';
export const REMINDERS_LINK = '/settings?tab=reminders';

interface PlanInput {
  subscription: SubscriptionAccess | null | undefined;
  isError: boolean;
  now?: Date;
}

export function resolvePlanState({ subscription, isError, now = new Date() }: PlanInput): PlanState {
  if (subscription === undefined) return isError ? 'unknown' : 'loading';
  const view = getSubscriptionView(subscription, now);
  if (view.hasAccess) return 'pro';
  if (view.kind === 'past_due_expired') return 'payment_pending';
  return 'free';
}

export interface ProGate {
  locked: boolean;
  showBadge: boolean;
  showTooltip: boolean;
  showLockedBanner: boolean;
  offersUpgrade: boolean;
  showPlanUnknown: boolean;
  selectAction: 'none' | 'upgrade_prompt' | 'payment_pending';
  sidebarOpens: 'settings' | 'upgrade_prompt';
}

export function getProGate(state: PlanState): ProGate {
  const free = state === 'free';
  return {
    locked: state !== 'pro',
    showBadge: free,
    showTooltip: free,
    showLockedBanner: free,
    offersUpgrade: free,
    showPlanUnknown: state === 'unknown',
    selectAction: free ? 'upgrade_prompt' : state === 'payment_pending' ? 'payment_pending' : 'none',
    sidebarOpens: free ? 'upgrade_prompt' : 'settings',
  };
}

interface KeyLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
}

const NON_SELECTING_KEYS = new Set(['Tab', 'Escape', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'ContextMenu']);

export function isLockedSelectKey({ key, ctrlKey, metaKey, altKey }: KeyLike): boolean {
  if (ctrlKey || metaKey || altKey) return false;
  return !NON_SELECTING_KEYS.has(key) && !/^F\d{1,2}$/.test(key);
}

export function overdueNoticeText(count: number): string {
  const noun = count === 1 ? 'factura vencida' : 'facturas vencidas';
  return `Tienes ${count} ${noun}. Mejora a Pro para recordatorios automáticos`;
}

export interface ReminderValues {
  enabled: boolean;
  frequencyDays: number;
  maxReminders: number;
}

interface StoredReminderSettings {
  enabled: boolean | null;
  frequency_days: number | null;
  max_reminders: number | null;
}

export function getDisplayedReminderValues(
  state: PlanState,
  stored: StoredReminderSettings | null | undefined
): ReminderValues {
  if (state !== 'pro' || !stored) return { ...REMINDER_DEFAULTS };
  return {
    enabled: stored.enabled ?? REMINDER_DEFAULTS.enabled,
    frequencyDays: stored.frequency_days ?? REMINDER_DEFAULTS.frequencyDays,
    maxReminders: stored.max_reminders ?? REMINDER_DEFAULTS.maxReminders,
  };
}