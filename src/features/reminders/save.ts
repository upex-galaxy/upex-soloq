import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';
import { createServerFromRequest } from '@/platform/supabase/server';
import { findSubscriptionSnapshot, snapshotToAccess, type SubscriptionSnapshot } from '@/adapters/billing';
import {
  PAYMENT_PENDING_LINK_LABEL,
  PAYMENT_PENDING_MESSAGE,
  PLAN_UNKNOWN_MESSAGE,
  REMINDER_DEFAULTS,
} from '@/lib/pro-gate';
import { getSubscriptionView } from '@/lib/subscription';
import {
  PRO_REQUIRED_MESSAGE,
  SAVE_FAILED_MESSAGE,
  planReminderSave,
  type ReminderSaveResponse,
} from '@/lib/reminder-settings';

export interface ReminderSaveResult {
  status: number;
  body: ReminderSaveResponse;
}

export interface ReminderSaveDeps {
  getSupabase: (request: Request) => Promise<SupabaseClient<Database>>;
  findSnapshot: (input: {
    supabase: SupabaseClient<Database>;
    userId: string;
  }) => Promise<{ snapshot: SubscriptionSnapshot | null; error: unknown }>;
}

const PAYMENT_PENDING_FULL_MESSAGE = `${PAYMENT_PENDING_MESSAGE} ${PAYMENT_PENDING_LINK_LABEL}.`;

const proRequired = (): ReminderSaveResult => ({
  status: 403,
  body: { code: 'pro_required', error: PRO_REQUIRED_MESSAGE },
});

const saveFailed = (): ReminderSaveResult => ({
  status: 500,
  body: { code: 'save_failed', error: SAVE_FAILED_MESSAGE },
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function saveReminderSettings(
  input: { request: Request },
  deps?: ReminderSaveDeps
): Promise<ReminderSaveResult> {
  try {
    const getSupabase = deps?.getSupabase ?? (createServerFromRequest as ReminderSaveDeps['getSupabase']);
    const supabase = await getSupabase(input.request);
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { status: 401, body: { code: 'unauthorized', error: 'No autorizado' } };
    }

    const payload: unknown = await input.request.json().catch(() => null);
    if (!isRecord(payload) || typeof payload.enabled !== 'boolean') {
      return { status: 400, body: { code: 'invalid', error: 'Solicitud inválida' } };
    }

    const findSnapshot = deps?.findSnapshot ?? findSubscriptionSnapshot;
    const { snapshot, error: snapshotError } = await findSnapshot({ supabase, userId: user.id });

    if (snapshotError) {
      console.error('Error reading subscription for reminder settings:', snapshotError);
      return { status: 503, body: { code: 'plan_unknown', error: PLAN_UNKNOWN_MESSAGE } };
    }

    const view = getSubscriptionView(snapshot ? snapshotToAccess(snapshot) : null);
    if (!view.hasAccess) {
      if (view.kind === 'past_due_expired') {
        return { status: 403, body: { code: 'payment_pending', error: PAYMENT_PENDING_FULL_MESSAGE } };
      }
      return proRequired();
    }

    const { data: current, error: readError } = await supabase
      .from('reminder_settings')
      .select('id, enabled')
      .eq('user_id', user.id)
      .maybeSingle();

    if (readError) {
      console.error('Error reading reminder settings before save:', readError);
      return saveFailed();
    }

    const plan = planReminderSave({
      enabled: payload.enabled,
      frequency: payload.frequency_days,
      maxReminders: payload.max_reminders,
      previousEnabled: current?.enabled ?? REMINDER_DEFAULTS.enabled,
    });

    if (plan.kind === 'invalid') {
      return { status: 422, body: { code: 'invalid', errors: plan.errors } };
    }

    const now = new Date().toISOString();
    const columns =
      plan.kind === 'save_all'
        ? {
            enabled: plan.values.enabled,
            frequency_days: plan.values.frequencyDays,
            max_reminders: plan.values.maxReminders,
            updated_at: now,
          }
        : { enabled: false, updated_at: now };

    if (current) {
      const { data: updated, error: updateError } = await supabase
        .from('reminder_settings')
        .update(columns)
        .eq('id', current.id)
        .eq('user_id', user.id)
        .select('id');

      if (updateError) {
        console.error('Error updating reminder settings:', updateError);
        return saveFailed();
      }
      if (!updated || updated.length === 0) return proRequired();
    } else {
      const { error: insertError } = await supabase
        .from('reminder_settings')
        .insert({ user_id: user.id, ...columns });

      if (insertError) {
        if (insertError.code === '42501') return proRequired();
        console.error('Error creating reminder settings:', insertError);
        return saveFailed();
      }
    }

    return { status: 200, body: {} };
  } catch (error) {
    console.error('Unexpected error in PUT /api/reminder-settings:', error);
    return saveFailed();
  }
}
