import { DISPOSABLE_DOMAINS } from './disposable-domains';

export type EmailCheckStatus = 'ok' | 'typo' | 'disposable' | 'no_mx';

export type MxLookupResult = 'has_mx' | 'no_mx' | 'unknown';

const TYPO_TARGETS = [
  'gmail.com',
  'yahoo.com',
  'hotmail.com',
  'outlook.com',
  'icloud.com',
] as const;

const KNOWN_DOMAINS: ReadonlySet<string> = new Set([
  ...TYPO_TARGETS,
  'aol.com',
  'gmx.com',
  'hotmail.com.ar',
  'hotmail.com.mx',
  'hotmail.es',
  'live.com',
  'live.com.mx',
  'mail.com',
  'me.com',
  'msn.com',
  'outlook.com.mx',
  'outlook.es',
  'proton.me',
  'protonmail.com',
  'ymail.com',
  'yahoo.com.ar',
  'yahoo.com.br',
  'yahoo.com.mx',
  'yahoo.es',
  'zoho.com',
]);

const MAX_TYPO_DISTANCE = 2;

const NO_MX_ERROR_CODES: ReadonlySet<string> = new Set(['ENODATA', 'ENOTFOUND']);

export function getEmailDomain(email: string): string | null {
  const trimmed = email.trim().toLowerCase();
  const at = trimmed.lastIndexOf('@');
  if (at < 1 || at === trimmed.length - 1) return null;
  return trimmed.slice(at + 1);
}

export function hasValidTld(domain: string): boolean {
  const labels = domain.split('.');
  if (labels.length < 2) return false;
  return /^[a-z]{2,}$/.test(labels[labels.length - 1] ?? '');
}

function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(
        (previous[j] ?? 0) + 1,
        (current[j - 1] ?? 0) + 1,
        (previous[j - 1] ?? 0) + cost
      );
    }
    previous = current;
  }
  return previous[b.length] ?? 0;
}

export function suggestEmailCorrection(email: string): string | null {
  const domain = getEmailDomain(email);
  if (!domain || KNOWN_DOMAINS.has(domain)) return null;

  let best: { target: string; distance: number } | null = null;
  for (const target of TYPO_TARGETS) {
    const distance = editDistance(domain, target);
    if (distance <= MAX_TYPO_DISTANCE && (!best || distance < best.distance)) {
      best = { target, distance };
    }
  }
  if (!best) return null;

  const trimmed = email.trim();
  return `${trimmed.slice(0, trimmed.lastIndexOf('@') + 1)}${best.target}`;
}

export function isDisposableDomain(domain: string): boolean {
  const normalized = domain.trim().toLowerCase();
  const labels = normalized.split('.');
  for (let i = 0; i < labels.length - 1; i += 1) {
    if (DISPOSABLE_DOMAINS.has(labels.slice(i).join('.'))) return true;
  }
  return false;
}

export type MxLookupOutcome =
  | { records: ReadonlyArray<{ exchange: string }> }
  | { errorCode: string | undefined };

export function classifyMxLookup(outcome: MxLookupOutcome): MxLookupResult {
  if ('errorCode' in outcome) {
    return outcome.errorCode && NO_MX_ERROR_CODES.has(outcome.errorCode) ? 'no_mx' : 'unknown';
  }
  const usable = outcome.records.filter(record => record.exchange.replace(/\./g, '') !== '');
  return usable.length > 0 ? 'has_mx' : 'no_mx';
}

export function resolveEmailStatus(input: { email: string; mx: MxLookupResult }): {
  status: EmailCheckStatus;
  suggestion?: string;
} {
  const domain = getEmailDomain(input.email);
  if (!domain) return { status: 'ok' };

  const suggestion = suggestEmailCorrection(input.email);
  if (suggestion) return { status: 'typo', suggestion };
  if (isDisposableDomain(domain)) return { status: 'disposable' };
  if (input.mx === 'no_mx') return { status: 'no_mx' };
  return { status: 'ok' };
}
