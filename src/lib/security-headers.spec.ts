import { describe, expect, it } from 'vitest';
import { getPathMatch } from 'next/dist/shared/lib/router/utils/path-match';
import { contentSecurityPolicy, securityHeaders } from './security-headers';

const oracleUrl = 'https://oracle.example/api/';

function directive(csp: string, name: string): string[] | undefined {
  return csp
    .split('; ')
    .map((d) => d.split(' '))
    .find(([key]) => key === name)
    ?.slice(1);
}

describe('contentSecurityPolicy', () => {
  it('forbids framing by default and allows it only when asked', () => {
    expect(directive(contentSecurityPolicy({ oracleUrl }), 'frame-ancestors')).toEqual(["'none'"]);
    expect(
      directive(contentSecurityPolicy({ oracleUrl, frameable: true }), 'frame-ancestors'),
    ).toBeUndefined();
  });

  it('lets the browser call the oracle origin and nothing else', () => {
    expect(directive(contentSecurityPolicy({ oracleUrl }), 'connect-src')).toEqual([
      "'self'",
      'https://oracle.example',
    ]);
  });

  it('allows no eval, inline <style> or websocket in production', () => {
    const csp = contentSecurityPolicy({ oracleUrl });
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).not.toContain('ws:');
    expect(directive(csp, 'style-src-elem')).toEqual(["'self'"]);
    expect(directive(csp, 'script-src-attr')).toEqual(["'none'"]);
  });

  it('allows what `next dev` needs in development', () => {
    const csp = contentSecurityPolicy({ oracleUrl, isDev: true });
    expect(directive(csp, 'script-src')).toContain("'unsafe-eval'");
    expect(directive(csp, 'connect-src')).toContain('ws:');
  });

  it.each(['', 'oracle.example', 'javascript:alert(1)', "https://x.example; script-src *"])(
    'throws on a bad oracle URL instead of emitting a broken policy: %j',
    (bad) => {
      expect(() => contentSecurityPolicy({ oracleUrl: bad })).toThrow(/NEXT_PUBLIC_ORACLE_URL/);
    },
  );
});

describe('securityHeaders', () => {
  const rules = securityHeaders({ oracleUrl });
  const [site, embed] = rules.map((r) => Object.fromEntries(r.headers.map((h) => [h.key, h.value])));

  it('blocks framing everywhere except the widget', () => {
    expect(site['X-Frame-Options']).toBe('DENY');
    expect(site['Content-Security-Policy']).toContain("frame-ancestors 'none'");
    expect(embed['X-Frame-Options']).toBeUndefined();
    expect(embed['Content-Security-Policy']).not.toContain('frame-ancestors');
  });

  it.each([
    [`/embed/C${'A'.repeat(55)}`, true],
    ['/', false],
    ['/trade', false],
    ['/embed', false],
    ['/embed/nope', false],
    [`/embed/C${'A'.repeat(55)}/more`, false],
    [`/embed/C${'A'.repeat(56)}`, false],
  ])('%s: frameable is %s', (path, frameable) => {
    const matching = rules.filter((r) => getPathMatch(r.source)(path));
    expect(matching).toHaveLength(1);
    expect(matching[0] === rules[1]).toBe(frameable);
  });

  it('sends the shared headers on both, and keeps passkeys usable', () => {
    for (const headers of [site, embed]) {
      expect(headers['X-Content-Type-Options']).toBe('nosniff');
      expect(headers['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
      expect(headers['Permissions-Policy']).toContain('publickey-credentials-get=(self)');
      expect(headers['Permissions-Policy']).toContain('publickey-credentials-create=(self)');
    }
  });
});
