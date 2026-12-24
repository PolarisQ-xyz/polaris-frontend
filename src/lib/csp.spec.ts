import { describe, expect, it } from 'vitest';
import { buildCsp, connectSrcFromEnv, cspHeaderName, frameAncestorsFor, generateNonce } from './csp';

const base = {
  nonce: 'abc123',
  frameAncestors: "'none'",
  connectSrc: ['https://oracle.example'],
  isDev: false,
};
const directive = (csp: string, name: string) => csp.split('; ').find((d) => d.startsWith(`${name} `));

describe('buildCsp', () => {
  it('embeds the real nonce in script-src, never a placeholder', () => {
    const csp = buildCsp(base);
    expect(directive(csp, 'script-src')).toBe("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(csp).not.toContain('{{');
  });

  it('adds unsafe-eval and HMR websockets only in dev', () => {
    const dev = buildCsp({ ...base, isDev: true });
    expect(directive(dev, 'script-src')).toContain("'unsafe-eval'");
    expect(directive(dev, 'connect-src')).toContain('ws:');
    expect(dev).not.toContain('upgrade-insecure-requests');

    const prod = buildCsp(base);
    expect(prod).not.toContain('unsafe-eval');
    expect(directive(prod, 'connect-src')).toBe("connect-src 'self' https://oracle.example");
    expect(prod).toContain('upgrade-insecure-requests');
  });

  it('uses the given frame-ancestors', () => {
    expect(directive(buildCsp({ ...base, frameAncestors: '*' }), 'frame-ancestors')).toBe(
      'frame-ancestors *',
    );
  });

  it('adds report-uri only for a valid URL', () => {
    expect(buildCsp({ ...base, reportUri: 'https://r.example/csp' })).toContain(
      'report-uri https://r.example/csp',
    );
    expect(buildCsp({ ...base, reportUri: 'not a url' })).not.toContain('report-uri');
    expect(buildCsp(base)).not.toContain('report-uri');
  });
});

describe('frameAncestorsFor', () => {
  it.each([
    ['/embed/C123', '*'],
    ['/embed', '*'],
    ['/', "'none'"],
    ['/market/C123', "'none'"],
    ['/embedded', "'none'"],
    ['/admin', "'none'"],
  ])('%s → %s', (path, expected) => {
    expect(frameAncestorsFor(path)).toBe(expected);
  });
});

describe('cspHeaderName', () => {
  it('defaults to report-only and enforces only on CSP_REPORT_ONLY=0', () => {
    expect(cspHeaderName({})).toBe('Content-Security-Policy-Report-Only');
    expect(cspHeaderName({ CSP_REPORT_ONLY: '1' })).toBe('Content-Security-Policy-Report-Only');
    expect(cspHeaderName({ CSP_REPORT_ONLY: '0' })).toBe('Content-Security-Policy');
  });
});

describe('connectSrcFromEnv', () => {
  it('collects oracle and RPC origins, deduped', () => {
    expect(
      connectSrcFromEnv({
        NEXT_PUBLIC_ORACLE_URL: 'https://oracle.example/api',
        NEXT_PUBLIC_STELLAR_RPC_URL: 'https://rpc1.example/x, https://rpc2.example,https://rpc1.example/y',
      }),
    ).toEqual(['https://oracle.example', 'https://rpc1.example', 'https://rpc2.example']);
  });

  it('falls back to public testnet RPC', () => {
    expect(connectSrcFromEnv({})).toEqual(['https://soroban-testnet.stellar.org']);
  });
});

describe('generateNonce', () => {
  it('is fresh every call and base64', () => {
    const a = generateNonce();
    expect(a).toMatch(/^[A-Za-z0-9+/]+=*$/);
    expect(generateNonce()).not.toBe(a);
  });
});
