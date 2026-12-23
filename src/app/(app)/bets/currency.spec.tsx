// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, text } from '@/test/render';
import { DisplayCurrencyProvider, DISPLAY_CURRENCY_KEY } from '@/lib/display-currency';
import PortfolioPage from './page';

vi.mock('@/lib/wallet-provider', () => ({ useWallet: () => ({ wallet: { address: 'GTEST' } }) }));
vi.mock('@/lib/api', () => ({ api: {} }));
vi.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => {
    const responses: Record<string, unknown> = {
      markets: [{ contractId: 'C1', feedId: 1 }],
      'display-currency-rate': { priceCents: 25 },
      market: { strikePriceCents: '15' },
      state: { status: 'Open' },
      position: { yes: '20000000', no: '0' },
      price: { yesBps: 5000, noBps: 5000 },
    };
    return { data: responses[queryKey[0]] };
  },
}));

afterEach(() => {
  cleanup();
  localStorage.removeItem(DISPLAY_CURRENCY_KEY);
});

it('shows USD for both the position and its current value', async () => {
  localStorage.setItem(DISPLAY_CURRENCY_KEY, 'usd');
  await render(<DisplayCurrencyProvider><PortfolioPage /></DisplayCurrencyProvider>);
  expect(text()).toContain('≈ $0.50 YES / ≈ $0.00 NO');
  expect(text()).toContain('≈ $0.25');
});
