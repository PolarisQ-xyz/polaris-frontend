import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './fixtures/test';

// The admin key gate (no key in sessionStorage): the input must have an
// accessible name, so axe reports no serious/critical violations (#326).
test('admin gate has an accessible key input and no serious axe violations', async ({ page }) => {
  await page.goto('/admin');
  await page.waitForLoadState('networkidle');
  await expect(page.getByLabel('Admin key')).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  const blocking = violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.impact} ${v.id}: ${v.help} (${v.nodes.length} node(s)) — ${v.helpUrl}`);
  expect(blocking).toEqual([]);
});
