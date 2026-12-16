const ALLOWED_PROTECTED_PREFIXES = [
  '/dashboard',
  '/clients',
  '/invoices',
  '/settings',
  '/onboarding',
] as const;

export function getSafeLoginRedirect(rawRedirect: string | null | undefined): string {
  if (!rawRedirect) {
    return '/dashboard';
  }

  const trimmed = rawRedirect.trim();

  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    trimmed.includes('\r') ||
    trimmed.includes('\n')
  ) {
    return '/dashboard';
  }

  try {
    const parsed = new URL(trimmed, 'https://soloq.local');
    if (parsed.origin !== 'https://soloq.local') {
      return '/dashboard';
    }

    const pathname = parsed.pathname;
    const isAllowed = ALLOWED_PROTECTED_PREFIXES.some(
      prefix => pathname === prefix || pathname.startsWith(`${prefix}/`)
    );

    if (!isAllowed) {
      return '/dashboard';
    }

    return `${pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return '/dashboard';
  }
}
