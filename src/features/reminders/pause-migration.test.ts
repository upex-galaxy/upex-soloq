import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const sql = readFileSync(
  join(import.meta.dir, '../../../supabase/migrations/20270101120000_sq62_invoice_reminder_pauses.sql'),
  'utf8'
);

function functionBody(name: string): string {
  const start = sql.indexOf(`create or replace function public.${name}(`);
  expect(start).toBeGreaterThan(-1);
  const end = sql.indexOf('$$;', sql.indexOf('as $$', start));
  return sql.slice(start, end);
}

describe('SQ-62 migration guards (AC2, AC3, AC9, AC12, AC17)', () => {
  it('gives authenticated users read access only, so no direct write is possible', () => {
    expect(sql).toContain('grant select on public.invoice_reminder_pauses to authenticated');
    expect(sql).not.toMatch(/grant[^;]*(insert|update|delete)[^;]*to authenticated/i);
    expect(sql).not.toMatch(/create policy[^;]*for (insert|update|delete|all)/i);
    expect(sql).toMatch(/invoice_reminder_pauses_select_own[\s\S]*?user_id = \(select auth\.uid\(\)\)/);
  });

  it('stores the note apart from the invoice and caps it at 200 characters', () => {
    expect(sql).toContain('create table if not exists public.invoice_reminder_pauses');
    expect(sql).toContain('char_length(note) <= 200');
    expect(sql).not.toMatch(/alter table public\.invoices/i);
  });

  it('requires the owner and Pro access, and locks the invoice, in pause and resume', () => {
    for (const name of ['pause_invoice_reminders', 'resume_invoice_reminders']) {
      const body = functionBody(name);
      expect(body).toContain('auth.uid()');
      expect(body).toContain('public.has_pro_access()');
      expect(body).toContain('user_id = v_uid');
      expect(body).toContain('for update');
    }
  });

  it('only allows pausing a sent or overdue invoice without a payment', () => {
    const body = functionBody('pause_invoice_reminders');
    expect(body).toContain("v_inv.status not in ('sent', 'overdue')");
    expect(body).toContain('p.deleted_at is null');
  });

  it('makes the reservation refuse a paused invoice after taking the same lock', () => {
    const body = functionBody('reserve_invoice_reminder');
    const lock = body.indexOf('for update');
    const check = body.indexOf('invoice_reminder_pauses');
    expect(lock).toBeGreaterThan(-1);
    expect(check).toBeGreaterThan(lock);
    expect(body.slice(check)).toContain('return null');
  });

  it('keeps the reservation signature so the deployed code keeps working', () => {
    expect(sql).toContain('public.reserve_invoice_reminder(p_invoice_id uuid, p_today date)');
    expect(sql).toContain('returns uuid');
  });
});
