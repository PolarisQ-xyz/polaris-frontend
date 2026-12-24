// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import AllMarketsPage from './page';
import { cleanup, render, text } from '@/test/render';

const m = vi.hoisted(() => ({ markets: [] as unknown[] }));

vi.mock('next/link', () => ({ default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a> }));
vi.mock('@tanstack/react-query', () => ({
  useQuery: (opts: { queryKey: unknown[] }) =>
    opts.queryKey[0] === 'markets' ? { data: m.markets, isLoading: false, error: null } : { data: m.markets[0], isLoading: false, error: null },
}));
vi.mock('@/lib/api', () => ({ api: { listMarkets: vi.fn(), getMarket: vi.fn(), getPrice: vi.fn() } }));
vi.mock('@/lib/watchlist', () => ({ useWatchlist: () => ({ ids: [], isWatched: () => false, toggle: vi.fn() }) }));

afterEach(cleanup);

describe('/markets countdown', () => {
  it('renders a live "closes in" countdown for an open market without throwing', async () => {
    m.markets = [
      {
        contractId: 'C1',
        strikePriceCents: '12000',
        expiry: Math.floor(Date.now() / 1000) + 3 * 3600 + 30 * 60,
        status: 'watching',
      },
    ];
    await render(<AllMarketsPage />);
    expect(text()).toMatch(/3h 2\dm|3h 3\dm/);
  });
});
