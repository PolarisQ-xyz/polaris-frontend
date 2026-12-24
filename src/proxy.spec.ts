import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { proxy } from './proxy';

const run = (path: string) => proxy(new NextRequest(`https://polaris.example${path}`));

function cspOf(res: Response): { name: string; value: string } {
  for (const name of ['content-security-policy', 'content-security-policy-report-only']) {
    const value = res.headers.get(name);
    if (value) return { name, value };
  }
  throw new Error('no CSP header on response');
}

const nonceIn = (csp: string) => /'nonce-([^']+)'/.exec(csp)?.[1];

afterEach(() => vi.unstubAllEnvs());

describe('proxy CSP (#289)', () => {
  it('sends a real nonce, never the {{NONCE}} placeholder, and forwards it to rendering', () => {
    const res = run('/');
    const { value } = cspOf(res);
    const nonce = nonceIn(value);
    expect(nonce).toBeTruthy();
    expect(value).not.toContain('{{NONCE}}');
    // NextResponse.next({ request: { headers } }) forwards overridden request
    // headers as x-middleware-request-*: Next reads the nonce from these.
    expect(res.headers.get('x-middleware-request-x-nonce')).toBe(nonce);
    expect(nonceIn(res.headers.get(`x-middleware-request-${cspOf(res).name}`) ?? '')).toBe(nonce);
  });

  it('issues a different nonce per request', () => {
    expect(nonceIn(cspOf(run('/')).value)).not.toBe(nonceIn(cspOf(run('/')).value));
  });

  it("keeps frame-ancestors * on /embed/* and 'none' elsewhere", () => {
    expect(cspOf(run('/embed/CABC')).value).toContain('frame-ancestors *');
    for (const path of ['/', '/market/CABC', '/admin']) {
      expect(cspOf(run(path)).value).toContain("frame-ancestors 'none'");
    }
  });

  it('is report-only by default and enforcing with CSP_REPORT_ONLY=0', () => {
    expect(cspOf(run('/')).name).toBe('content-security-policy-report-only');
    vi.stubEnv('CSP_REPORT_ONLY', '0');
    expect(cspOf(run('/')).name).toBe('content-security-policy');
  });
});
