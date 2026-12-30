import { NextResponse } from 'next/server';
import { saveReminderSettings } from '@/features/reminders';
import type { ReminderSaveResponse } from '@/lib/reminder-settings';

export async function PUT(request: Request): Promise<NextResponse<ReminderSaveResponse>> {
  const result = await saveReminderSettings({ request });
  return NextResponse.json(result.body, { status: result.status });
}
