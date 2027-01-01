export const PAUSE_NOTE_MAX_LENGTH = 200;

export const PAUSED_INDICATOR_LABEL = 'Recordatorios pausados';
export const PAUSE_ACTION_LABEL = 'Pausar recordatorios';
export const RESUME_ACTION_LABEL = 'Reanudar recordatorios';
export const PAUSED_MESSAGE = 'Recordatorios pausados para esta factura';
export const RESUMED_MESSAGE = 'Recordatorios reanudados para esta factura';
export const NOTE_TOO_LONG_MESSAGE = `La nota no puede superar ${PAUSE_NOTE_MAX_LENGTH} caracteres`;
export const PAUSE_STATUS_MESSAGE = 'Solo puedes pausar los recordatorios de facturas enviadas o vencidas.';
export const PAUSE_NOT_FOUND_MESSAGE = 'Factura no encontrada';
export const ALREADY_PAUSED_MESSAGE =
  'Los recordatorios de esta factura ya estaban pausados. Reanúdalos para cambiar la nota.';

export type PauseFailureCode =
  | 'unauthorized'
  | 'pro_required'
  | 'payment_pending'
  | 'plan_unknown'
  | 'invalid'
  | 'not_found'
  | 'invoice_status'
  | 'already_paused'
  | 'save_failed';

export interface PauseResponse {
  code?: PauseFailureCode;
  error?: string;
}

export type PauseNoteResult = { ok: true; note: string | null } | { ok: false; error: string };

export function normalizePauseNote(raw: unknown): PauseNoteResult {
  if (raw === undefined || raw === null) return { ok: true, note: null };
  if (typeof raw !== 'string') return { ok: false, error: NOTE_TOO_LONG_MESSAGE };
  if (raw.trim() === '') return { ok: true, note: null };
  if (raw.length > PAUSE_NOTE_MAX_LENGTH) return { ok: false, error: NOTE_TOO_LONG_MESSAGE };
  return { ok: true, note: raw };
}

export type PauseAction = 'pause' | 'resume' | 'none';

export interface PauseViewInput {
  hasPro: boolean;
  remindersOn: boolean;
  status: string | null;
  paused: boolean;
}

export interface PauseView {
  indicator: boolean;
  action: PauseAction;
}

function isRemindableStatus(status: string | null): boolean {
  return status === 'sent' || status === 'overdue';
}

export function resolvePauseView({ hasPro, remindersOn, status, paused }: PauseViewInput): PauseView {
  if (!isRemindableStatus(status)) return { indicator: false, action: 'none' };
  const canChange = hasPro && remindersOn;
  if (paused) return { indicator: true, action: canChange ? 'resume' : 'none' };
  return { indicator: false, action: canChange ? 'pause' : 'none' };
}

export function storedNoteMatches(requested: string | null, stored: string | null): boolean {
  return (requested ?? null) === (stored ?? null);
}

export function shouldRenderPauseControl(view: PauseView, dialogOpen: boolean): boolean {
  return dialogOpen || view.indicator || view.action !== 'none';
}
