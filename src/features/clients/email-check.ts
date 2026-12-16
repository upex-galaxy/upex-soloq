import { resolveMx } from 'node:dns/promises';
import { createServerFromRequest } from '@/platform/supabase/server';
import {
  classifyMxLookup,
  getEmailDomain,
  hasValidTld,
  resolveEmailStatus,
  type EmailCheckStatus,
  type MxLookupResult,
} from '@/lib/utils/email-deliverability';
import { checkEmailRequestSchema } from '@/lib/validations/client';

export interface CheckEmailResponse {
  status?: EmailCheckStatus;
  suggestion?: string;
  error?: string;
}

export type MxResolver = (domain: string) => Promise<ReadonlyArray<{ exchange: string }>>;

export const MX_LOOKUP_TIMEOUT_MS = 3000;

export interface MxLookupOptions {
  resolver?: MxResolver;
  timeoutMs?: number;
}

export async function lookupMx(
  domain: string,
  { resolver = resolveMx, timeoutMs = MX_LOOKUP_TIMEOUT_MS }: MxLookupOptions = {}
): Promise<MxLookupResult> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<MxLookupResult>(resolve => {
    timer = setTimeout(() => resolve('unknown'), timeoutMs);
  });
  const lookup = resolver(domain).then(
    records => classifyMxLookup({ records }),
    (error: unknown) =>
      classifyMxLookup({ errorCode: (error as { code?: string } | null)?.code })
  );
  try {
    return await Promise.race([lookup, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export async function evaluateEmailDeliverability(
  email: string,
  options: MxLookupOptions = {}
): Promise<{ status: EmailCheckStatus; suggestion?: string }> {
  const domain = getEmailDomain(email);
  if (!domain) return { status: 'ok' };

  const offline = resolveEmailStatus({ email, mx: 'unknown' });
  if (offline.status !== 'ok') return offline;

  const mx = await lookupMx(domain, options);
  return resolveEmailStatus({ email, mx });
}

export async function checkClientEmail(input: {
  request: Request;
}): Promise<{ status: number; body: CheckEmailResponse }> {
  try {
    const supabase = await createServerFromRequest(input.request);
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { status: 401, body: { error: 'No autorizado' } };
    }

    const parsed = checkEmailRequestSchema.safeParse(await input.request.json());
    const domain = parsed.success ? getEmailDomain(parsed.data.email) : null;

    if (!parsed.success || !domain || !hasValidTld(domain)) {
      return { status: 400, body: { error: 'Ingresa un email válido' } };
    }

    const result = await evaluateEmailDeliverability(parsed.data.email);
    return { status: 200, body: result };
  } catch (error) {
    console.error('Unexpected error in POST /api/clients/check-email:', error);
    return { status: 500, body: { error: 'Error al verificar el email' } };
  }
}
