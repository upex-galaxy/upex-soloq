import { describe, expect, it } from 'bun:test';

import { normalizePauseNote, NOTE_TOO_LONG_MESSAGE } from '@/lib/invoice-reminder-pause';
import { resolveTextareaMaxLength } from './textarea-with-counter';

describe('resolveTextareaMaxLength', () => {
  it('keeps the hard cap by default', () => {
    expect(resolveTextareaMaxLength(200, false)).toBe(200);
  });

  it('removes the cap when overflow is allowed so pasted text is not cut', () => {
    expect(resolveTextareaMaxLength(200, true)).toBeUndefined();
  });
});

describe('pause note limit with uncut input', () => {
  it('rejects a pasted 201 character note and keeps it intact', () => {
    const pasted = 'a'.repeat(201);
    expect(normalizePauseNote(pasted)).toEqual({ ok: false, error: NOTE_TOO_LONG_MESSAGE });
  });

  it('accepts 199 and 200 characters', () => {
    expect(normalizePauseNote('a'.repeat(199)).ok).toBe(true);
    expect(normalizePauseNote('a'.repeat(200)).ok).toBe(true);
  });

  it('treats a long spaces-only note as no note', () => {
    expect(normalizePauseNote(' '.repeat(250))).toEqual({ ok: true, note: null });
  });
});
