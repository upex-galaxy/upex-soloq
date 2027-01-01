import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';
import { createServerFromRequest } from '@/platform/supabase/server';
import { findSubscriptionSnapshot, snapshotToAccess, type SubscriptionSnapshot } from '@/adapters/billing';
import { PAYMENT_PENDING_LINK_LABEL, PAYMENT_PENDING_MESSAGE, PLAN_UNKNOWN_MESSAGE } from '@/lib/pro-gate';
import { getSubscriptionView } from '@/lib/subscription';
import { PRO_REQUIRED_MESSAGE, SAVE_FAILED_MESSAGE } from '@/lib/reminder-settings';
import {
  ALREADY_PAUSED_MESSAGE,
  PAUSE_NOT_FOUND_MESSAGE,
  PAUSE_STATUS_MESSAGE,
  normalizePauseNote,
  storedNoteMatches,
  type PauseResponse,
} from '@/lib/invoice-reminder-pause';

export interface ReminderPauseResult {
  status: number;
  body: PauseResponse;
}

export interface ReminderPauseDeps {
  getSupabase: (request: Request) => Promise<SupabaseClient<Database>>;
  findSnapshot: (input: {
    supabase: SupabaseClient<Database>;
    userId: string;
  }) => Promise<{ snapshot: SubscriptionSnapshot | null; error: unknown }>;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAYMENT_PENDING_FULL_MESSAGE = `${PAYMENT_PENDING_MESSAGE} ${PAYMENT_PENDING_LINK_LABEL}.`;

const ok = (): ReminderPauseResult => ({ status: 200, body: {} });
const proRequired = (): ReminderPauseResult => ({
  status: 403,
  body: { code: 'pro_required', error: PRO_REQUIRED_MESSAGE },
});
const saveFailed = (): ReminderPauseResult => ({
  status: 500,
  body: { code: 'save_failed', error: SAVE_FAILED_MESSAGE },
});
const notFound = (): ReminderPauseResult => ({
  status: 404,
  body: { code: 'not_found', error: PAUSE_NOT_FOUND_MESSAGE },
});

function mapDatabaseError(error: { message?: string; code?: string }): ReminderPauseResult {
  const message = error.message ?? '';
  if (message.includes('pro_required')) return proRequired();
  if (message.includes('invoice_not_found')) return notFound();
  if (message.includes('invoice_status')) {
    return { status: 409, body: { code: 'invoice_status', error: PAUSE_STATUS_MESSAGE } };
  }
  if (message.includes('unauthorized')) {
    return { status: 401, body: { code: 'unauthorized', error: 'No autorizado' } };
  }
  console.error('Error changing the reminder pause:', error);
  return saveFailed();
}

async function gate(
  input: { request: Request; invoiceId: string },
  deps: ReminderPauseDeps | undefined
): Promise<
  | { result: ReminderPauseResult }
  | { supabase: SupabaseClient<Database> }
> {
  const { request, invoiceId } = input;
  const getSupabase = deps?.getSupabase ?? (createServerFromRequest as ReminderPauseDeps['getSupabase']);
  const supabase = await getSupabase(request);
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { result: { status: 401, body: { code: 'unauthorized', error: 'No autorizado' } } };
  }
  if (!UUID_PATTERN.test(invoiceId)) return { result: notFound() };

  const findSnapshot = deps?.findSnapshot ?? findSubscriptionSnapshot;
  const { snapshot, error: snapshotError } = await findSnapshot({ supabase, userId: user.id });
  if (snapshotError) {
    console.error('Error reading subscription for the reminder pause:', snapshotError);
    return { result: { status: 503, body: { code: 'plan_unknown', error: PLAN_UNKNOWN_MESSAGE } } };
  }

  const view = getSubscriptionView(snapshot ? snapshotToAccess(snapshot) : null);
  if (!view.hasAccess) {
    if (view.kind === 'past_due_expired') {
      return {
        result: { status: 403, body: { code: 'payment_pending', error: PAYMENT_PENDING_FULL_MESSAGE } },
      };
    }
    return { result: proRequired() };
  }
  return { supabase };
}

export async function pauseInvoiceReminders(
  input: { request: Request; invoiceId: string },
  deps?: ReminderPauseDeps
): Promise<ReminderPauseResult> {
  try {
    const payload: unknown = await input.request.json().catch(() => null);
    const raw =
      typeof payload === 'object' && payload !== null && !Array.isArray(payload)
        ? (payload as Record<string, unknown>).note
        : undefined;
    const note = normalizePauseNote(raw);
    if (!note.ok) return { status: 422, body: { code: 'invalid', error: note.error } };

    const checked = await gate(input, deps);
    if ('result' in checked) return checked.result;

    const { error } = await checked.supabase.rpc('pause_invoice_reminders', {
      p_invoice_id: input.invoiceId,
      p_note: note.note,
    });
    if (error) return mapDatabaseError(error);

    const { data: stored, error: readError } = await checked.supabase
      .from('invoice_reminder_pauses')
      .select('note')
      .eq('invoice_id', input.invoiceId)
      .maybeSingle();
    if (readError || !stored) {
      console.error('Error reading back the reminder pause:', readError);
      return saveFailed();
    }
    if (!storedNoteMatches(note.note, stored.note)) {
      return { status: 409, body: { code: 'already_paused', error: ALREADY_PAUSED_MESSAGE } };
    }
    return ok();
  } catch (error) {
    console.error('Unexpected error pausing invoice reminders:', error);
    return saveFailed();
  }
}

export async function resumeInvoiceReminders(
  input: { request: Request; invoiceId: string },
  deps?: ReminderPauseDeps
): Promise<ReminderPauseResult> {
  try {
    const checked = await gate(input, deps);
    if ('result' in checked) return checked.result;

    const { error } = await checked.supabase.rpc('resume_invoice_reminders', {
      p_invoice_id: input.invoiceId,
    });
    if (error) return mapDatabaseError(error);
    return ok();
  } catch (error) {
    console.error('Unexpected error resuming invoice reminders:', error);
    return saveFailed();
  }
}
