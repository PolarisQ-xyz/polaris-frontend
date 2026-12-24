// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, click, render } from '@/test/render';
import AppLayout from './layout';
import AllMarketsPage from './markets/page';

const route = vi.hoisted(() => ({ path: '/markets' }));
vi.mock('next/navigation', () => ({ usePathname: () => route.path }));
vi.mock('@/components/auth-controls', () => ({ AuthControls: () => null }));
vi.mock('@/lib/wallet-provider', () => ({ useWallet: () => ({ wallet: { address: 'test' } }) }));
vi.mock('@/lib/use-portfolio-value', () => ({
  usePortfolioValue: () => ({ total: 10000000n, hasPosition: true }),
}));
vi.mock('@/lib/display-currency', () => ({ useFormatStroops: () => () => '≈ $0.25' }));
vi.mock('@/lib/api', () => ({ api: {} }));
vi.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => {
    const market = { contractId: 'C1', status: 'watching', expiry: Math.floor(Date.now() / 1000) + 300, strikePriceCents: '25' };
    const data: Record<string, unknown> = { markets: [market], market, price: { yesBps: 5000, noBps: 5000 } };
    return { data: data[queryKey[0]] };
  },
}));

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});

afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.theme;
  localStorage.clear();
  vi.unstubAllGlobals();
});

it.each([
  ['/', 'Markets'], ['/markets', 'Markets'], ['/market/C1', 'Markets'],
  ['/perpetuals', 'Perpetuals'], ['/perpetual/C1', 'Perpetuals'], ['/bets', 'Portfolio'],
])('marks exactly one visible section for %s', async (path, label) => {
  route.path = path;
  const { container } = await render(<AppLayout>Content</AppLayout>);
  const active = container.querySelectorAll('nav [aria-current="page"]');
  expect(active).toHaveLength(1);
  expect(active[0].textContent).toBe(label);
  expect(active[0].classList.contains('underline')).toBe(true);
  expect(container.textContent).toContain('≈ $0.25 in play');
});

it('respects the pre-paint theme and saves the next choice', async () => {
  document.documentElement.dataset.theme = 'dark';
  const { container } = await render(<AppLayout>Content</AppLayout>);
  const button = container.querySelector<HTMLButtonElement>('button[aria-label*="theme"]')!;
  expect(button.textContent).toContain('☀');
  await click(button);
  expect(document.documentElement.dataset.theme).toBe('light');
  expect(localStorage.getItem('theme')).toBe('light');
});

it('renders a live countdown for an open market', async () => {
  const { container } = await render(<AllMarketsPage />);
  expect(container.querySelector('a[href="/market/C1"]')?.textContent).toMatch(/[45]m/);
});
