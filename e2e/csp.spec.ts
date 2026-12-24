import { test, expect } from './fixtures/test';
import { MARKET_ID } from './fixtures/data';

/**
 * #289: the CSP carries a real per-request nonce, Next's scripts carry it,
 * and normal page loads produce no violations. Violations are collected
 * from `securitypolicyviolation` events, which fire in both report-only and
 * enforcing mode, plus any console line mentioning the policy.
 */
const pages = [
  { path: '/', frameAncestors: "'none'" },
  { path: `/market/${MARKET_ID}`, frameAncestors: "'none'" },
  { path: `/embed/${MARKET_ID}`, frameAncestors: '*' },
];

for (const { path, frameAncestors } of pages) {
  test(`no CSP violations on ${path}`, async ({ page }) => {
    const consoleViolations: string[] = [];
    page.on('console', (msg) => {
      if (/content security policy/i.test(msg.text())) consoleViolations.push(msg.text());
    });
    await page.addInitScript(() => {
      const w = window as unknown as { __cspViolations: string[] };
      w.__cspViolations = [];
      document.addEventListener('securitypolicyviolation', (e) => {
        w.__cspViolations.push(
          `${e.violatedDirective} blocked ${e.blockedURI || 'inline'} (${e.sourceFile}:${e.lineNumber})`,
        );
      });
    });

    const response = await page.goto(path);
    await page.waitForLoadState('networkidle');

    const headers = response!.headers();
    const csp = headers['content-security-policy'] ?? headers['content-security-policy-report-only'];
    expect(csp, 'CSP header present').toBeTruthy();
    expect(csp).not.toContain('{{NONCE}}');
    const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
    expect(nonce, 'real nonce in script-src').toBeTruthy();
    expect(csp).toContain(`frame-ancestors ${frameAncestors}`);

    // Every server-rendered <script> (Next's inline bootstrap and chunk tags,
    // our theme script) must carry this response's nonce. Scripts inserted
    // later by those trusted scripts (chunk loader, HMR) need none: that's
    // what 'strict-dynamic' is for.
    const scriptTags = (await response!.text()).match(/<script\b[^>]*>/g) ?? [];
    expect(scriptTags.length).toBeGreaterThan(0);
    expect(scriptTags.filter((tag) => !tag.includes(`nonce="${nonce}"`))).toEqual([]);

    const violations = await page.evaluate(
      () => (window as unknown as { __cspViolations: string[] }).__cspViolations,
    );
    expect([...violations, ...consoleViolations]).toEqual([]);
  });
}

test('each request gets a fresh nonce', async ({ request }) => {
  const nonceOf = async () => {
    const res = await request.get('/');
    const h = res.headers();
    return /'nonce-([^']+)'/.exec(
      h['content-security-policy'] ?? h['content-security-policy-report-only'] ?? '',
    )?.[1];
  };
  const [a, b] = [await nonceOf(), await nonceOf()];
  expect(a).toBeTruthy();
  expect(a).not.toBe(b);
});
