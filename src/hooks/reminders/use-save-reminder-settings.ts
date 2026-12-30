'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  SAVE_FAILED_MESSAGE,
  type ReminderSaveRequest,
  type ReminderSaveResponse,
} from '@/lib/reminder-settings';

export type SaveReminderOutcome = { ok: true } | { ok: false; response: ReminderSaveResponse };

async function putReminderSettings(request: ReminderSaveRequest): Promise<SaveReminderOutcome> {
  try {
    const res = await fetch('/api/reminder-settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
    const body = (await res.json().catch(() => ({}))) as ReminderSaveResponse;
    if (res.ok) return { ok: true };
    return { ok: false, response: { ...body, code: body.code ?? 'save_failed' } };
  } catch {
    return { ok: false, response: { code: 'save_failed', error: SAVE_FAILED_MESSAGE } };
  }
}

export function useSaveReminderSettings() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: putReminderSettings,
    onSuccess: async outcome => {
      if (outcome.ok) {
        await queryClient.invalidateQueries({ queryKey: ['reminder-settings'] });
        return;
      }
      const code = outcome.response.code;
      if (code === 'pro_required' || code === 'payment_pending') {
        await queryClient.invalidateQueries({ queryKey: ['subscription'] });
      }
    },
  });
}
