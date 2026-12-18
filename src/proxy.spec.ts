import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { proxy } from './proxy';

afterEach(() => {
  vi.unstubAllEnvs();
});

function run(pathname: string) {
  return proxy(new NextRequest(new URL(pathname, 'http://localhost')));
}

function nonceOf(csp: string): string {
  const match = csp.match(/'nonce-([^']+)'/);
  expect(match).not.toBeNull();
  return match![1];
}

describe('proxy CSP nonce', () => {
  it('sets a CSP header with a nonce and forwards the same nonce on x-nonce', () => {
    const res = run('/');
    const csp = res.headers.get('Content-Security-Policy-Report-Only');
    expect(csp).not.toBeNull();
    expect(csp).not.toContain('{{NONCE}}');

    const nonce = nonceOf(csp!);
    expect(nonce.length).toBeGreaterThanOrEqual(16);
    expect(res.headers.get('x-middleware-request-x-nonce')).toBe(nonce);
  });

  it('generates a different nonce for every request', () => {
    const first = nonceOf(run('/').headers.get('Content-Security-Policy-Report-Only')!);
    const second = nonceOf(run('/').headers.get('Content-Security-Policy-Report-Only')!);
    expect(first).not.toBe(second);
  });

  it('keeps frame-ancestors * on /embed/* and refuses framing elsewhere', () => {
    expect(run('/embed/CMARKET').headers.get('Content-Security-Policy-Report-Only')).toContain(
      'frame-ancestors *',
    );
    expect(run('/market/CMARKET').headers.get('Content-Security-Policy-Report-Only')).toContain(
      "frame-ancestors 'none'",
    );
  });

  it('uses the enforcing header name when CSP_REPORT_ONLY=0', () => {
    vi.stubEnv('CSP_REPORT_ONLY', '0');
    const res = run('/');
    expect(res.headers.get('Content-Security-Policy-Report-Only')).toBeNull();
    const csp = res.headers.get('Content-Security-Policy');
    expect(csp).not.toBeNull();
    expect(csp).toContain("'nonce-");
    expect(csp).not.toContain('{{NONCE}}');
  });
});
