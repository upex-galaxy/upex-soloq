import { NextRequest, NextResponse } from 'next/server';
import { createQaPracticeSession } from '@/features/qa-session';

export async function POST(request: NextRequest) {
  let preset: unknown = 'populated';

  try {
    const contentType = request.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const body = (await request.json()) as { preset?: unknown };
      preset = body?.preset;
    }
  } catch {
    return NextResponse.json(
      { error: 'Cuerpo JSON inválido.' },
      { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
    );
  }

  const outcome = await createQaPracticeSession({
    request,
    requestCookies: request.cookies.getAll(),
    preset,
  });

  const headers: Record<string, string> = {
    'Cache-Control': 'private, no-store',
  };

  if (outcome.retryAfterSeconds) {
    headers['Retry-After'] = String(outcome.retryAfterSeconds);
  }

  if (!outcome.ok) {
    return NextResponse.json(
      { error: outcome.error },
      { status: outcome.status, headers }
    );
  }

  const response = NextResponse.json(
    { redirectTo: outcome.redirectTo ?? '/dashboard' },
    { status: outcome.status, headers }
  );

  for (const cookie of outcome.cookies ?? []) {
    response.cookies.set(cookie.name, cookie.value, cookie.options);
  }

  return response;
}
