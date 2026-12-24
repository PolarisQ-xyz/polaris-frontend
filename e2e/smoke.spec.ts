import { test, expect } from './fixtures/test';
import { mockOracle } from './fixtures/mock-oracle';
import { MARKET_ID, PERP_ID } from './fixtures/data';

/** Every route renders a heading (or, for headless pages, visible body text) without a `pageerror` or console error. */
const routes = [
  '/',
  '/markets',
  '/perpetuals',
  `/market/${MARKET_ID}`,
  `/perpetual/${PERP_ID}`,
  '/bets',
  '/docs',
  '/welcome',
  '/create',
  '/settings',
  '/admin',
  `/embed/${MARKET_ID}`,
];

for (const path of routes) {
  test(`renders ${path}`, async ({ page, errors }) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const heading = page.getByRole('heading').first();
    if (await heading.count()) await expect(heading).toBeVisible();
    else await expect(page.locator('body')).not.toBeEmpty();
    expect(errors).toEqual([]);
  });
}

test('renders /admin/markets once the admin gate is open', async ({ page, errors }) => {
  // The gate probes /admin/overview; a 200 with the overview shape opens it.
  await page.addInitScript(() => window.sessionStorage.setItem('polaris.adminKey', 'smoke-key'));
  await mockOracle(page, {
    '/admin/overview': {
      totalMarkets: 0,
      totalPerpetuals: 0,
      totalWalletActions: 0,
      vaultBalanceStroops: null,
      marketsByStatus: {},
      perpetualsByStatus: {},
      settlementChecksByOutcome: { ok: 0, failed: 0, skipped: 0 },
    },
  });
  await page.goto('/admin/markets');
  await page.waitForLoadState('networkidle');
  const heading = page.getByRole('heading').first();
  if (await heading.count()) await expect(heading).toBeVisible();
  else await expect(page.locator('body')).not.toBeEmpty();
  expect(errors).toEqual([]);
});

test('renders the 404 page for an unknown path', async ({ page, errors }) => {
  await page.goto('/this-does-not-exist');
  await page.waitForLoadState('networkidle');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  expect(errors).toEqual([]);
});
