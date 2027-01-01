'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createClient } from '@/lib/supabase/client';
import { SAVE_FAILED_MESSAGE } from '@/lib/reminder-settings';
import type { PauseResponse } from '@/lib/invoice-reminder-pause';

export const PAUSES_QUERY_KEY = ['invoice-reminder-pauses'] as const;

export type InvoicePauses = Map<string, string | null>;

export function useInvoiceReminderPauses() {
  return useQuery<InvoicePauses>({
    queryKey: PAUSES_QUERY_KEY,
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase.from('invoice_reminder_pauses').select('invoice_id, note');
      if (error) throw error;
      return new Map(data.map(row => [row.invoice_id, row.note]));
    },
    staleTime: 30 * 1000,
  });
}

export type PauseOutcome = { ok: true } | { ok: false; response: PauseResponse };

interface PauseInput {
  invoiceId: string;
  note?: string | null;
}

async function send(invoiceId: string, init: RequestInit): Promise<PauseOutcome> {
  try {
    const res = await fetch(`/api/invoices/${invoiceId}/reminder-pause`, {
      ...init,
      headers: { 'Content-Type': 'application/json' },
    });
    if (res.ok) return { ok: true };
    const body = (await res.json().catch(() => ({}))) as PauseResponse;
    return { ok: false, response: { ...body, code: body.code ?? 'save_failed' } };
  } catch {
    return { ok: false, response: { code: 'save_failed', error: SAVE_FAILED_MESSAGE } };
  }
}

function useChange(run: (input: PauseInput) => Promise<PauseOutcome>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: async outcome => {
      if (outcome.ok) {
        await queryClient.invalidateQueries({ queryKey: PAUSES_QUERY_KEY });
        return;
      }
      const code = outcome.response.code;
      if (code === 'pro_required' || code === 'payment_pending') {
        await queryClient.invalidateQueries({ queryKey: ['subscription'] });
      }
      if (code === 'already_paused') {
        await queryClient.invalidateQueries({ queryKey: PAUSES_QUERY_KEY });
      }
      if (code === 'invoice_status' || code === 'not_found') {
        await queryClient.invalidateQueries({ queryKey: ['invoice'] });
        await queryClient.invalidateQueries({ queryKey: ['invoices'] });
      }
    },
  });
}

export function usePauseInvoiceReminders() {
  return useChange(({ invoiceId, note }) =>
    send(invoiceId, { method: 'POST', body: JSON.stringify({ note: note ?? null }) })
  );
}

export function useResumeInvoiceReminders() {
  return useChange(({ invoiceId }) => send(invoiceId, { method: 'DELETE' }));
}
