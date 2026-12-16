'use client';

import { useCallback } from 'react';
import type { EmailCheckStatus } from '@/lib/utils/email-deliverability';

export interface EmailCheckResult {
  status: EmailCheckStatus;
  suggestion?: string;
}

export function useCheckEmail() {
  return useCallback(async (email: string): Promise<EmailCheckResult> => {
    try {
      const response = await fetch('/api/clients/check-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      if (!response.ok) return { status: 'ok' };
      const result = (await response.json()) as Partial<EmailCheckResult>;
      return { status: result.status ?? 'ok', suggestion: result.suggestion };
    } catch {
      return { status: 'ok' };
    }
  }, []);
}
