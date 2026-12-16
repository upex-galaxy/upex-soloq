import { describe, expect, it } from 'bun:test';
import {
  classifyMxLookup,
  getEmailDomain,
  hasValidTld,
  isDisposableDomain,
  resolveEmailStatus,
  suggestEmailCorrection,
} from './email-deliverability';
import { clientFormSchema } from '@/lib/validations/client';

describe('suggestEmailCorrection', () => {
  it('suggests gmail.com for gmial.com', () => {
    expect(suggestEmailCorrection('client@gmial.com')).toBe('client@gmail.com');
  });

  it('suggests corrections for yahoo and hotmail variants', () => {
    expect(suggestEmailCorrection('a@yaho.com')).toBe('a@yahoo.com');
    expect(suggestEmailCorrection('a@hotmial.com')).toBe('a@hotmail.com');
    expect(suggestEmailCorrection('a@gmail.co')).toBe('a@gmail.com');
  });

  it('does not flag correct, subaddressed or .com.mx addresses', () => {
    expect(suggestEmailCorrection('john@gmail.com')).toBeNull();
    expect(suggestEmailCorrection('john+tag@gmail.com')).toBeNull();
    expect(suggestEmailCorrection('john@empresa.com.mx')).toBeNull();
    expect(suggestEmailCorrection('john@yahoo.com.mx')).toBeNull();
    expect(suggestEmailCorrection('john@hotmail.com.mx')).toBeNull();
    expect(suggestEmailCorrection('john@mail.com')).toBeNull();
    expect(suggestEmailCorrection('john@validcompany.com')).toBeNull();
  });

  it('keeps the original local part when correcting', () => {
    expect(suggestEmailCorrection('john+tag@gmial.com')).toBe('john+tag@gmail.com');
  });
});

describe('isDisposableDomain', () => {
  it('detects listed domains and their subdomains', () => {
    expect(isDisposableDomain('tempmail.com')).toBe(true);
    expect(isDisposableDomain('MAILINATOR.com')).toBe(true);
    expect(isDisposableDomain('eu.mailinator.com')).toBe(true);
  });

  it('does not flag regular domains', () => {
    expect(isDisposableDomain('gmail.com')).toBe(false);
    expect(isDisposableDomain('validcompany.com')).toBe(false);
    expect(isDisposableDomain('notmailinator.com')).toBe(false);
  });
});

describe('format helpers', () => {
  it('extracts the domain of the last @', () => {
    expect(getEmailDomain('John@Example.COM')).toBe('example.com');
    expect(getEmailDomain('invalid')).toBeNull();
  });

  it('requires a TLD', () => {
    expect(hasValidTld('invalid')).toBe(false);
    expect(hasValidTld('empresa.com.mx')).toBe(true);
  });

  it('keeps rejecting john@invalid in the shared schema', () => {
    const result = clientFormSchema.safeParse({ name: 'John', email: 'john@invalid' });
    expect(result.success).toBe(false);
  });
});

describe('classifyMxLookup', () => {
  it('has_mx when usable records exist', () => {
    expect(classifyMxLookup({ records: [{ exchange: 'mx.example.com' }] })).toBe('has_mx');
  });

  it('no_mx for empty or null-MX records', () => {
    expect(classifyMxLookup({ records: [] })).toBe('no_mx');
    expect(classifyMxLookup({ records: [{ exchange: '' }] })).toBe('no_mx');
    expect(classifyMxLookup({ records: [{ exchange: '.' }] })).toBe('no_mx');
  });

  it('no_mx for definitive DNS misses', () => {
    expect(classifyMxLookup({ errorCode: 'ENODATA' })).toBe('no_mx');
    expect(classifyMxLookup({ errorCode: 'ENOTFOUND' })).toBe('no_mx');
  });

  it('unknown for timeouts and server failures', () => {
    expect(classifyMxLookup({ errorCode: 'ETIMEOUT' })).toBe('unknown');
    expect(classifyMxLookup({ errorCode: 'ESERVFAIL' })).toBe('unknown');
    expect(classifyMxLookup({ errorCode: undefined })).toBe('unknown');
  });
});

describe('resolveEmailStatus', () => {
  it('ok for a valid domain with MX', () => {
    expect(resolveEmailStatus({ email: 'john@validcompany.com', mx: 'has_mx' })).toEqual({
      status: 'ok',
    });
  });

  it('typo wins over MX result', () => {
    expect(resolveEmailStatus({ email: 'client@gmial.com', mx: 'no_mx' })).toEqual({
      status: 'typo',
      suggestion: 'client@gmail.com',
    });
  });

  it('disposable wins over MX result', () => {
    expect(resolveEmailStatus({ email: 'client@tempmail.com', mx: 'has_mx' })).toEqual({
      status: 'disposable',
    });
  });

  it('no_mx only when the lookup says so', () => {
    expect(resolveEmailStatus({ email: 'a@sinmx.example', mx: 'no_mx' })).toEqual({
      status: 'no_mx',
    });
    expect(resolveEmailStatus({ email: 'a@sinmx.example', mx: 'unknown' })).toEqual({
      status: 'ok',
    });
  });
});
