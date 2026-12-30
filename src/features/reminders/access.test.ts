import { describe, expect, it } from 'bun:test';
import { isAuthorizedRun, resolveRunScope } from './access';

const SECRET = 'a-secret-with-enough-length';
const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';

describe('isAuthorizedRun (AC19)', () => {
  it('accepts the exact bearer secret', () => {
    expect(isAuthorizedRun(`Bearer ${SECRET}`, SECRET)).toBe(true);
  });

  it('rejects everyone when the secret is not configured', () => {
    expect(isAuthorizedRun('Bearer ', undefined)).toBe(false);
    expect(isAuthorizedRun('Bearer undefined', undefined)).toBe(false);
    expect(isAuthorizedRun(`Bearer ${SECRET}`, '')).toBe(false);
  });

  it('rejects a secret that is too short to protect the job', () => {
    expect(isAuthorizedRun('Bearer short', 'short')).toBe(false);
  });

  it('rejects a missing, malformed or wrong credential', () => {
    expect(isAuthorizedRun(null, SECRET)).toBe(false);
    expect(isAuthorizedRun(SECRET, SECRET)).toBe(false);
    expect(isAuthorizedRun('Bearer wrong-secret-with-enough-length', SECRET)).toBe(false);
    expect(isAuthorizedRun('Basic dXNlcjpwYXNz', SECRET)).toBe(false);
  });
});

describe('resolveRunScope (AC20)', () => {
  it('is production only when the host and the explicit flag both say so', () => {
    expect(resolveRunScope({ VERCEL_ENV: 'production', REMINDERS_ENVIRONMENT: 'production' })).toEqual({
      kind: 'production',
    });
  });

  it('is a test scope in every other case', () => {
    for (const env of [
      {},
      { VERCEL_ENV: 'production' },
      { REMINDERS_ENVIRONMENT: 'production' },
      { VERCEL_ENV: 'preview', REMINDERS_ENVIRONMENT: 'production' },
      { VERCEL_ENV: 'production', REMINDERS_ENVIRONMENT: 'Production ' },
    ]) {
      expect(resolveRunScope(env).kind).toBe('test');
    }
  });

  it('handles nobody when the test list is empty or missing', () => {
    expect(resolveRunScope({})).toEqual({ kind: 'test', userIds: [] });
    expect(resolveRunScope({ REMINDERS_TEST_USER_IDS: ' , ' })).toEqual({ kind: 'test', userIds: [] });
  });

  it('keeps only valid, unique ids from the list', () => {
    const scope = resolveRunScope({
      REMINDERS_TEST_USER_IDS: `${USER_A}, not-an-id ,${USER_B.toUpperCase()},${USER_A}`,
    });
    expect(scope).toEqual({ kind: 'test', userIds: [USER_A, USER_B] });
  });

  it('ignores the test list in production', () => {
    expect(
      resolveRunScope({
        VERCEL_ENV: 'production',
        REMINDERS_ENVIRONMENT: 'production',
        REMINDERS_TEST_USER_IDS: USER_A,
      })
    ).toEqual({ kind: 'production' });
  });
});
