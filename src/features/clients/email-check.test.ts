import { describe, expect, it } from 'bun:test';
import { evaluateEmailDeliverability, lookupMx, type MxResolver } from './email-check';

const withRecords: MxResolver = async () => [{ exchange: 'mx.validcompany.com' }];
const dnsError = (code: string): MxResolver => async () => {
  throw Object.assign(new Error(code), { code });
};
const hangs: MxResolver = () => new Promise(() => {});

describe('lookupMx', () => {
  it('has_mx with records', async () => {
    expect(await lookupMx('validcompany.com', { resolver: withRecords })).toBe('has_mx');
  });

  it('no_mx on ENODATA', async () => {
    expect(await lookupMx('nomx.example', { resolver: dnsError('ENODATA') })).toBe('no_mx');
  });

  it('unknown on DNS failure', async () => {
    expect(await lookupMx('x.example', { resolver: dnsError('ESERVFAIL') })).toBe('unknown');
  });

  it('unknown on timeout', async () => {
    expect(await lookupMx('slow.example', { resolver: hangs, timeoutMs: 20 })).toBe('unknown');
  });
});

describe('evaluateEmailDeliverability', () => {
  it('ok for a valid domain', async () => {
    expect(await evaluateEmailDeliverability('john@validcompany.com', { resolver: withRecords })).toEqual({
      status: 'ok',
    });
  });

  it('no_mx warning when the domain has no MX', async () => {
    expect(
      await evaluateEmailDeliverability('john@nomx.example', { resolver: dnsError('ENODATA') })
    ).toEqual({ status: 'no_mx' });
  });

  it('never warns on timeout or lookup failure', async () => {
    expect(await evaluateEmailDeliverability('john@slow.example', { resolver: hangs, timeoutMs: 20 })).toEqual({
      status: 'ok',
    });
    expect(
      await evaluateEmailDeliverability('john@x.example', { resolver: dnsError('ETIMEOUT') })
    ).toEqual({ status: 'ok' });
  });

  it('skips the DNS lookup for typos and disposable domains', async () => {
    let calls = 0;
    const counting: MxResolver = async () => {
      calls += 1;
      return [];
    };
    expect(await evaluateEmailDeliverability('client@gmial.com', { resolver: counting })).toEqual({
      status: 'typo',
      suggestion: 'client@gmail.com',
    });
    expect(await evaluateEmailDeliverability('client@tempmail.com', { resolver: counting })).toEqual({
      status: 'disposable',
    });
    expect(calls).toBe(0);
  });

  it('does not flag subaddressed gmail or .com.mx domains', async () => {
    expect(await evaluateEmailDeliverability('john+tag@gmail.com', { resolver: withRecords })).toEqual({
      status: 'ok',
    });
    expect(await evaluateEmailDeliverability('ana@empresa.com.mx', { resolver: withRecords })).toEqual({
      status: 'ok',
    });
  });
});
