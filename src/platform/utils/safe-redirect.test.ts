import { describe, expect, it } from 'bun:test';
import { getSafeLoginRedirect } from './safe-redirect';

describe('getSafeLoginRedirect', () => {
  it('allows protected app paths and subpaths', () => {
    expect(getSafeLoginRedirect('/dashboard')).toBe('/dashboard');
    expect(getSafeLoginRedirect('/invoices?status=overdue')).toBe('/invoices?status=overdue');
    expect(getSafeLoginRedirect('/clients/123')).toBe('/clients/123');
    expect(getSafeLoginRedirect('/settings')).toBe('/settings');
    expect(getSafeLoginRedirect('/onboarding')).toBe('/onboarding');
  });

  it('rejects external, protocol-relative, and non-protected paths', () => {
    expect(getSafeLoginRedirect(null)).toBe('/dashboard');
    expect(getSafeLoginRedirect('')).toBe('/dashboard');
    expect(getSafeLoginRedirect('https://evil.example/phish')).toBe('/dashboard');
    expect(getSafeLoginRedirect('//evil.example/phish')).toBe('/dashboard');
    expect(getSafeLoginRedirect('/\\evil.example')).toBe('/dashboard');
    expect(getSafeLoginRedirect('/api/clients')).toBe('/dashboard');
    expect(getSafeLoginRedirect('/login')).toBe('/dashboard');
  });
});
