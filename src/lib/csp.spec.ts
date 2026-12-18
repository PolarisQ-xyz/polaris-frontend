import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildCsp, cspFrameAncestors, cspHeaderName, generateNonce } from './csp';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('generateNonce', () => {
  it('returns a random base64 nonce for every call', () => {
    const a = generateNonce();
    const b = generateNonce();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9+/]+=*$/);
    expect(a.length).toBeGreaterThanOrEqual(16);
  });
});

describe('buildCsp', () => {
  it('puts the given nonce into script-src and leaves no placeholder behind', () => {
    const csp = buildCsp("'none'", 'test-nonce-123');
    expect(csp).toContain("script-src 'self' 'nonce-test-nonce-123' 'strict-dynamic'");
    expect(csp).not.toContain('{{NONCE}}');
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it('uses a different nonce per call', () => {
    expect(buildCsp("'none'", generateNonce())).not.toBe(buildCsp("'none'", generateNonce()));
  });

  it('keeps the frame-ancestors override for embed pages', () => {
    expect(buildCsp(cspFrameAncestors('/embed/abc'), 'n')).toContain('frame-ancestors *');
  });

  it('adds unsafe-eval outside production only', () => {
    vi.stubEnv('NODE_ENV', 'development');
    expect(buildCsp("'none'", 'n')).toContain("'unsafe-eval'");
    vi.stubEnv('NODE_ENV', 'production');
    expect(buildCsp("'none'", 'n')).not.toContain("'unsafe-eval'");
  });
});

describe('cspFrameAncestors', () => {
  it('reopens framing for /embed and /embed/* only', () => {
    expect(cspFrameAncestors('/embed')).toBe('*');
    expect(cspFrameAncestors('/embed/CMARKET')).toBe('*');
    expect(cspFrameAncestors('/')).toBe("'none'");
    expect(cspFrameAncestors('/market/CMARKET')).toBe("'none'");
    expect(cspFrameAncestors('/embedding')).toBe("'none'");
  });
});

describe('cspHeaderName', () => {
  it('defaults to report-only and switches to enforce mode with CSP_REPORT_ONLY=0', () => {
    expect(cspHeaderName()).toBe('Content-Security-Policy-Report-Only');
    vi.stubEnv('CSP_REPORT_ONLY', '0');
    expect(cspHeaderName()).toBe('Content-Security-Policy');
  });
});
