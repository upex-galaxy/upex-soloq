import {
  getQaPracticeConfig,
  isAllowedPracticeOrigin,
  type QaPracticePreset,
} from '@/platform/qa-access';
import {
  inspectExistingSession,
  provisionPracticeSession,
  type CookieToSet,
} from '@/adapters/qa-session';

const ipHits = new Map<string, number[]>();
const globalHits: number[] = [];

export interface CreateQaPracticeSessionInput {
  request: Request;
  requestCookies: Array<{ name: string; value: string }>;
  preset?: unknown;
}

export interface CreateQaPracticeSessionOutcome {
  ok: boolean;
  status: number;
  redirectTo?: string;
  error?: string;
  retryAfterSeconds?: number;
  cookies?: CookieToSet[];
}

function pruneWindow(timestamps: number[], windowMs: number): number[] {
  const cutoff = Date.now() - windowMs;
  return timestamps.filter(ts => ts > cutoff);
}

function getClientKey(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0]?.trim() || 'unknown';
  }
  return request.headers.get('x-real-ip')?.trim() || 'local';
}

function parsePreset(raw: unknown): QaPracticePreset | null {
  if (raw === undefined || raw === null || raw === '') {
    return 'populated';
  }
  if (raw === 'populated' || raw === 'empty') {
    return raw;
  }
  return null;
}

export async function createQaPracticeSession(
  input: CreateQaPracticeSessionInput
): Promise<CreateQaPracticeSessionOutcome> {
  const cfg = getQaPracticeConfig();

  if (!cfg.enabled) {
    return {
      ok: false,
      status: 404,
      error: 'El acceso de práctica QA no está habilitado en este entorno.',
    };
  }

  if (!isAllowedPracticeOrigin(input.request)) {
    return {
      ok: false,
      status: 403,
      error: 'Origen no permitido para iniciar una sesión de práctica.',
    };
  }

  const preset = parsePreset(input.preset);
  if (!preset) {
    return {
      ok: false,
      status: 400,
      error: 'Preset inválido. Usa "populated" o "empty".',
    };
  }

  const existing = await inspectExistingSession(input.requestCookies);
  if (existing) {
    if (existing.isPractice) {
      return {
        ok: true,
        status: 200,
        redirectTo: '/dashboard',
      };
    }

    return {
      ok: false,
      status: 409,
      error: 'Ya tienes una sesión real activa. Cierra sesión antes de entrar al modo práctica.',
    };
  }

  const now = Date.now();
  const validGlobal = pruneWindow(globalHits, cfg.rateWindowMs);
  globalHits.length = 0;
  globalHits.push(...validGlobal);

  if (globalHits.length >= cfg.maxGlobalPerWindow) {
    return {
      ok: false,
      status: 503,
      retryAfterSeconds: Math.ceil(cfg.rateWindowMs / 1000),
      error: 'Capacidad de sesiones de práctica temporalmente llena. Intenta en unos minutos.',
    };
  }

  const clientKey = getClientKey(input.request);
  const clientWindow = pruneWindow(ipHits.get(clientKey) ?? [], cfg.rateWindowMs);
  if (clientWindow.length >= cfg.maxPerIpPerWindow) {
    return {
      ok: false,
      status: 429,
      retryAfterSeconds: Math.ceil(cfg.rateWindowMs / 1000),
      error: 'Alcanzaste el límite de sesiones de práctica recientes. Intenta más tarde.',
    };
  }

  clientWindow.push(now);
  ipHits.set(clientKey, clientWindow);
  globalHits.push(now);

  try {
    const provisioned = await provisionPracticeSession({
      preset,
      ttlMinutes: cfg.ttlMinutes,
    });

    return {
      ok: true,
      status: 200,
      redirectTo: '/dashboard',
      cookies: provisioned.cookies,
    };
  } catch {
    return {
      ok: false,
      status: 503,
      error: 'No se pudo preparar la sesión de práctica en este momento.',
    };
  }
}
