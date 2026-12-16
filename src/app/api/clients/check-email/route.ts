import { NextResponse } from 'next/server';
import { checkClientEmail, type CheckEmailResponse } from '@/features/clients';

export async function POST(request: Request): Promise<NextResponse<CheckEmailResponse>> {
  const result = await checkClientEmail({ request });
  return NextResponse.json(result.body, { status: result.status });
}
