import { describe, expect, it } from 'bun:test';

import { businessNameSchema } from './business-profile';

describe('businessNameSchema', () => {
  it('rejects whitespace-only business names', () => {
    for (const invalid of ['     ', '  ', '\t\n  ']) {
      const result = businessNameSchema.safeParse({ businessName: invalid });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(
          'El nombre no puede ser solo espacios en blanco'
        );
      }
    }
  });

  it('rejects empty string and fewer than 2 characters', () => {
    for (const invalid of ['', 'A', ' ']) {
      const result = businessNameSchema.safeParse({ businessName: invalid });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(
          'El nombre debe tener al menos 2 caracteres'
        );
      }
    }
  });

  it('rejects strings with fewer than 2 non-whitespace characters', () => {
    for (const invalid of [' A ', '  x', 'x  ']) {
      const result = businessNameSchema.safeParse({ businessName: invalid });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(
          'El nombre no puede ser solo espacios en blanco'
        );
      }
    }
  });

  it('rejects business names exceeding 100 characters', () => {
    const result = businessNameSchema.safeParse({ businessName: 'a'.repeat(101) });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe(
        'El nombre no puede exceder 100 caracteres'
      );
    }
  });

  it('accepts valid business names up to 100 characters', () => {
    for (const valid of ['AB', 'Diseño Creativo García', '  Estudio Norte  ', 'a'.repeat(100)]) {
      const result = businessNameSchema.safeParse({ businessName: valid });
      expect(result.success).toBe(true);
    }
  });
});
