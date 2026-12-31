import { createHash, timingSafeEqual } from 'node:crypto';

export const MIN_CRON_SECRET_LENGTH = 16;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ReminderRunScope =
  | { kind: 'production' }
  | { kind: 'test'; userIds: string[] };

export interface ReminderEnv {
  CRON_SECRET?: string;
  VERCEL_ENV?: string;
  REMINDERS_ENVIRONMENT?: string;
  REMINDERS_TEST_USER_IDS?: string;
}

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

export function isAuthorizedRun(authorization: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < MIN_CRON_SECRET_LENGTH) return false;
  const match = /^Bearer (.+)$/.exec(authorization ?? '');
  if (!match) return false;
  return timingSafeEqual(digest(match[1]), digest(secret));
}

export function resolveRunScope(env: ReminderEnv): ReminderRunScope {
  if (env.VERCEL_ENV === 'production' && env.REMINDERS_ENVIRONMENT === 'production') {
    return { kind: 'production' };
  }
  const userIds = (env.REMINDERS_TEST_USER_IDS ?? '')
    .split(',')
    .map((id) => id.trim().toLowerCase())
    .filter((id) => UUID_PATTERN.test(id));
  return { kind: 'test', userIds: [...new Set(userIds)] };
}
