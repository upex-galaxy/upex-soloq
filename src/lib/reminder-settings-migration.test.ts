import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PAST_DUE_GRACE_DAYS } from './subscription';

const sql = readFileSync(
  join(import.meta.dir, '../../supabase/migrations/20261229120000_sq64_reminder_settings_pro_write_guard.sql'),
  'utf8'
);

describe('reminder_settings write guard migration', () => {
  it('uses the same grace period as the app', () => {
    expect(sql).toContain(`interval '${PAST_DUE_GRACE_DAYS} days'`);
  });

  it('guards insert, update and delete with Pro access and keeps select owner-only', () => {
    for (const name of ['insert_pro', 'update_pro', 'delete_pro']) {
      const policy = sql.slice(sql.indexOf(`reminder_settings_${name}`));
      expect(policy.slice(0, policy.indexOf(';'))).toContain('has_pro_access()');
    }
    const select = sql.slice(sql.indexOf('reminder_settings_select_own'));
    expect(select.slice(0, select.indexOf(';'))).not.toContain('has_pro_access');
  });

  it('never applies a policy to anon', () => {
    expect(sql).not.toMatch(/create policy[\s\S]*?to anon/);
  });
});
