const DEFAULT_PRACTICE_TTL_MINUTES = 60;
const DEFAULT_MAX_PER_IP_PER_WINDOW = 5;
const DEFAULT_MAX_GLOBAL_PER_WINDOW = 30;
const DEFAULT_RATE_WINDOW_MS = 10 * 60 * 1000;

export type QaPracticePreset = 'populated' | 'empty';

export interface QaPracticeConfig {
  enabled: boolean;
  ttlMinutes: number;
  maxPerIpPerWindow: number;
  maxGlobalPerWindow: number;
  rateWindowMs: number;
  environmentLabel: string;
}

export function isNonProductionDeployment(): boolean {
  const vercelEnv = process.env.VERCEL_ENV;
  if (vercelEnv) {
    return vercelEnv !== 'production';
  }
  return process.env.NODE_ENV !== 'production';
}

export function isQaPracticeEnabled(): boolean {
  if (!isNonProductionDeployment()) {
    return false;
  }

  if (process.env.QA_PRACTICE_ENABLED !== 'true') {
    return false;
  }

  return Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function getQaPracticeConfig(): QaPracticeConfig {
  return {
    enabled: isQaPracticeEnabled(),
    ttlMinutes: DEFAULT_PRACTICE_TTL_MINUTES,
    maxPerIpPerWindow: DEFAULT_MAX_PER_IP_PER_WINDOW,
    maxGlobalPerWindow: DEFAULT_MAX_GLOBAL_PER_WINDOW,
    rateWindowMs: DEFAULT_RATE_WINDOW_MS,
    environmentLabel: process.env.VERCEL_ENV || process.env.NODE_ENV || 'development',
  };
}

export function isAllowedPracticeOrigin(request: Request): boolean {
  const originHeader = request.headers.get('origin');
  const hostHeader = request.headers.get('host');

  if (!originHeader) {
    return true;
  }

  if (!hostHeader) {
    return false;
  }

  try {
    const originUrl = new URL(originHeader);
    return originUrl.host === hostHeader;
  } catch {
    return false;
  }
}

export function getRuntimeBuildSha(): string {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA || process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA;
  if (!sha || sha.trim().length === 0) {
    return 'Versión no disponible';
  }
  return sha.trim().slice(0, 7);
}
