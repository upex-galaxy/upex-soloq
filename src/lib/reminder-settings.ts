import type { ReminderValues } from '@/lib/pro-gate';

export const FREQUENCY_MIN = 1;
export const FREQUENCY_MAX = 30;
export const MAX_REMINDERS_MIN = 1;
export const MAX_REMINDERS_MAX = 10;

export const FREQUENCY_MIN_MESSAGE = 'La frecuencia debe ser de al menos 1 día';
export const FREQUENCY_MAX_MESSAGE = 'La frecuencia no puede superar 30 días';
export const MAX_REMINDERS_MIN_MESSAGE = 'Debes enviar al menos 1 recordatorio';
export const MAX_REMINDERS_MAX_MESSAGE = 'No puede superar 10 recordatorios';
export const WHOLE_NUMBER_MESSAGE = 'Ingresa un número entero';

export const OVERDUE_NOTE =
  'Los recordatorios también llegan a los clientes con facturas ya vencidas, a partir de la próxima revisión diaria.';
export const SAVED_MESSAGE = 'Configuración de recordatorios guardada';
export const PRO_REQUIRED_MESSAGE = 'Los recordatorios automáticos requieren Pro.';
export const SAVE_FAILED_MESSAGE = 'No pudimos guardar los cambios. Inténtalo de nuevo.';
export const LOAD_FAILED_MESSAGE = 'No pudimos cargar tus recordatorios. Inténtalo de nuevo.';

export interface ReminderFieldErrors {
  frequency?: string;
  maxReminders?: string;
}

export type ReminderSavePlan =
  | { kind: 'save_all'; values: ReminderValues }
  | { kind: 'turn_off_only' }
  | { kind: 'invalid'; errors: ReminderFieldErrors };

export type ReminderSaveFailureCode =
  | 'unauthorized'
  | 'pro_required'
  | 'payment_pending'
  | 'plan_unknown'
  | 'invalid'
  | 'save_failed';

export interface ReminderSaveRequest {
  enabled: boolean;
  frequency_days: unknown;
  max_reminders: unknown;
}

export interface ReminderSaveResponse {
  code?: ReminderSaveFailureCode;
  error?: string;
  errors?: ReminderFieldErrors;
  settings?: ReminderValues;
}

const WHOLE_NUMBER_PATTERN = /^-?\d+$/;

function parseWholeNumber(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isInteger(raw) ? raw : null;
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  if (!WHOLE_NUMBER_PATTERN.test(text)) return null;
  return Number(text);
}

function checkRange(
  raw: unknown,
  limits: { min: number; max: number; minMessage: string; maxMessage: string }
): { value: number } | { error: string } {
  const value = parseWholeNumber(raw);
  if (value === null) return { error: WHOLE_NUMBER_MESSAGE };
  if (value < limits.min) return { error: limits.minMessage };
  if (value > limits.max) return { error: limits.maxMessage };
  return { value };
}

export function validateReminderNumbers(
  frequency: unknown,
  maxReminders: unknown
): { values: Pick<ReminderValues, 'frequencyDays' | 'maxReminders'> } | { errors: ReminderFieldErrors } {
  const freq = checkRange(frequency, {
    min: FREQUENCY_MIN,
    max: FREQUENCY_MAX,
    minMessage: FREQUENCY_MIN_MESSAGE,
    maxMessage: FREQUENCY_MAX_MESSAGE,
  });
  const max = checkRange(maxReminders, {
    min: MAX_REMINDERS_MIN,
    max: MAX_REMINDERS_MAX,
    minMessage: MAX_REMINDERS_MIN_MESSAGE,
    maxMessage: MAX_REMINDERS_MAX_MESSAGE,
  });

  if ('value' in freq && 'value' in max) {
    return { values: { frequencyDays: freq.value, maxReminders: max.value } };
  }

  const errors: ReminderFieldErrors = {};
  if ('error' in freq) errors.frequency = freq.error;
  if ('error' in max) errors.maxReminders = max.error;
  return { errors };
}

export function planReminderSave(input: {
  enabled: boolean;
  frequency: unknown;
  maxReminders: unknown;
  previousEnabled: boolean;
}): ReminderSavePlan {
  const result = validateReminderNumbers(input.frequency, input.maxReminders);
  if ('values' in result) {
    return { kind: 'save_all', values: { enabled: input.enabled, ...result.values } };
  }
  if (!input.enabled && input.previousEnabled) return { kind: 'turn_off_only' };
  return { kind: 'invalid', errors: result.errors };
}
