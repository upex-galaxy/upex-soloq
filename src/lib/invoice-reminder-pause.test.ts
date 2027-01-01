import { describe, expect, it } from 'bun:test';
import {
  NOTE_TOO_LONG_MESSAGE,
  normalizePauseNote,
  resolvePauseView,
  shouldRenderPauseControl,
  storedNoteMatches,
  type PauseViewInput,
} from './invoice-reminder-pause';

const base: PauseViewInput = { hasPro: true, remindersOn: true, status: 'overdue', paused: false };

describe('resolvePauseView decision table (AC5, AC7, AC14, AC15)', () => {
  it('offers pause for sent and overdue invoices of a Pro user with reminders on', () => {
    expect(resolvePauseView({ ...base, status: 'sent' })).toEqual({ indicator: false, action: 'pause' });
    expect(resolvePauseView(base)).toEqual({ indicator: false, action: 'pause' });
  });

  it('offers nothing for draft, paid or cancelled invoices', () => {
    for (const status of ['draft', 'paid', 'cancelled', null]) {
      expect(resolvePauseView({ ...base, status })).toEqual({ indicator: false, action: 'none' });
    }
  });

  it('offers nothing on the Free plan or with reminders off', () => {
    expect(resolvePauseView({ ...base, hasPro: false })).toEqual({ indicator: false, action: 'none' });
    expect(resolvePauseView({ ...base, remindersOn: false })).toEqual({ indicator: false, action: 'none' });
  });

  it('offers resume with the indicator when paused', () => {
    expect(resolvePauseView({ ...base, paused: true })).toEqual({ indicator: true, action: 'resume' });
  });

  it('shows only the indicator when paused without Pro or with reminders off', () => {
    expect(resolvePauseView({ ...base, paused: true, hasPro: false })).toEqual({ indicator: true, action: 'none' });
    expect(resolvePauseView({ ...base, paused: true, remindersOn: false })).toEqual({
      indicator: true,
      action: 'none',
    });
  });

  it('hides everything while the invoice is paid, so it returns after a revert', () => {
    expect(resolvePauseView({ ...base, paused: true, status: 'paid' })).toEqual({ indicator: false, action: 'none' });
    expect(resolvePauseView({ ...base, paused: true, status: 'overdue' }).indicator).toBe(true);
  });
});

describe('normalizePauseNote (AC2, AC18, B6)', () => {
  it('treats a missing, empty or whitespace-only note as no note', () => {
    expect(normalizePauseNote(undefined)).toEqual({ ok: true, note: null });
    expect(normalizePauseNote(null)).toEqual({ ok: true, note: null });
    expect(normalizePauseNote('')).toEqual({ ok: true, note: null });
    expect(normalizePauseNote('   \n\t ')).toEqual({ ok: true, note: null });
  });

  it('keeps the note literally, accents and markup included', () => {
    const text = 'Cliente de vacaciones hasta 15/3, año <b>nuevo</b>';
    expect(normalizePauseNote(text)).toEqual({ ok: true, note: text });
  });

  it('accepts 199 and 200 characters and rejects 201', () => {
    expect(normalizePauseNote('a'.repeat(199)).ok).toBe(true);
    expect(normalizePauseNote('a'.repeat(200))).toEqual({ ok: true, note: 'a'.repeat(200) });
    expect(normalizePauseNote('a'.repeat(201))).toEqual({ ok: false, error: NOTE_TOO_LONG_MESSAGE });
  });

  it('rejects a note that is not text', () => {
    expect(normalizePauseNote(42).ok).toBe(false);
  });
});

describe('storedNoteMatches (SQ-664)', () => {
  it('matches equal notes and two missing notes', () => {
    expect(storedNoteMatches('Nota', 'Nota')).toBe(true);
    expect(storedNoteMatches(null, null)).toBe(true);
  });

  it('does not match different notes or a note against none', () => {
    expect(storedNoteMatches('Segunda nota', 'Primera nota')).toBe(false);
    expect(storedNoteMatches('Nota', null)).toBe(false);
    expect(storedNoteMatches(null, 'Nota')).toBe(false);
  });
});

describe('shouldRenderPauseControl (SQ-662)', () => {
  it('keeps the dialog rendered while it is open even when the plan reload leaves nothing to offer', () => {
    const none = resolvePauseView({ ...base, hasPro: false });
    expect(none).toEqual({ indicator: false, action: 'none' });
    expect(shouldRenderPauseControl(none, true)).toBe(true);
    expect(shouldRenderPauseControl(none, false)).toBe(false);
  });

  it('keeps it rendered after the invoice is marked as paid while the dialog is open', () => {
    const paid = resolvePauseView({ ...base, status: 'paid' });
    expect(shouldRenderPauseControl(paid, true)).toBe(true);
  });

  it('renders for any visible indicator or action', () => {
    expect(shouldRenderPauseControl(resolvePauseView(base), false)).toBe(true);
    expect(shouldRenderPauseControl(resolvePauseView({ ...base, paused: true }), false)).toBe(true);
  });
});
