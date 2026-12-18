import { test, expect } from '@playwright/test';
import { mockOracle } from './fixtures/mock-oracle';
import { MARKET_ID } from './fixtures/data';

test('markets shows a countdown and restores the selected theme before paint', async ({ page }) => {
  await mockOracle(page);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/markets');
  await expect(page.locator('nav [aria-current="page"]')).toHaveText('Markets');
  await expect(page.locator(`a[href="/market/${MARKET_ID}"]`)).toContainText(/\d+[dhms]\b/);
  await page.getByRole('button', { name: 'Toggle light/dark theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      if (!document.body) return;
      observer.disconnect();
      requestAnimationFrame(() => {
        document.documentElement.dataset.firstTheme = document.documentElement.dataset.theme ?? 'system';
      });
    });
    observer.observe(document, { childList: true, subtree: true });
  });
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-first-theme', 'dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});
