import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function headers(uri?: string) {
  vi.stubEnv('CSP_REPORT_URI', uri);
  vi.stubEnv('CSP_REPORT_ONLY', '1');
  const { default: config } = await import('../../next.config');
  const routes = await config.headers!();
  return routes.map(route => Object.fromEntries(route.headers.map(({ key, value }) => [key, value])));
}

it('omits both reporting mechanisms by default', async () => {
  for (const route of await headers()) {
    expect(route['Reporting-Endpoints']).toBeUndefined();
    expect(route['Content-Security-Policy-Report-Only']).not.toMatch(/report-uri|report-to/);
  }
});

it('reports app and embed violations without changing the framing rules', async () => {
  const uri = 'https://reports.example.org/polaris';
  const routes = await headers(uri);
  expect(routes).toHaveLength(2);
  for (const [index, route] of routes.entries()) {
    const policy = route['Content-Security-Policy-Report-Only'];
    expect(policy).toContain(`report-uri ${uri}; report-to csp`);
    expect(route['Reporting-Endpoints']).toBe(`csp="${uri}"`);
    expect(policy).toContain(index === 0 ? "frame-ancestors 'none'" : 'frame-ancestors *');
  }
});

it('rejects a collector value that adds a policy directive', async () => {
  await expect(headers('https://reports.example.org/; default-src *')).rejects.toThrow('CSP_REPORT_URI');
});
