// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import AllMarketsPage from './page';
import AllPerpetualsPage from '../perpetuals/page';
import { cleanup, flush, render, text } from '@/test/render';

const m = vi.hoisted(() => ({
  api: {
    listMarkets: vi.fn(),
    getMarket: vi.fn(),
    getPrice: vi.fn(),
    listPerpetuals: vi.fn(),
    getPerpetual: vi.fn(),
    getPerpetualPrice: vi.fn(),
  },
}));

vi.mock('next/link', () => ({ default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a> }));
vi.mock('@/lib/api', () => ({ api: m.api }));
vi.mock('@/lib/watchlist', () => ({ useWatchlist: () => ({ ids: [], isWatched: () => false, toggle: vi.fn() }) }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function wrap(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{ui}</QueryClientProvider>;
}

const price = { yesBps: 6000, noBps: 4000, yesBpsChange: null };
const expiry = Math.floor(Date.now() / 1000) + 7200;

describe('list rows render from list data', () => {
  it('/markets makes no getMarket calls and renders every row at once', async () => {
    m.api.listMarkets.mockResolvedValue([
      { contractId: 'A', strikePriceCents: '10000', expiry, status: 'watching' },
      { contractId: 'B', strikePriceCents: '20000', expiry, status: 'watching' },
    ]);
    m.api.getPrice.mockResolvedValue(price);
    await render(wrap(<AllMarketsPage />));
    await flush();
    expect(m.api.listMarkets).toHaveBeenCalledTimes(1);
    expect(m.api.getMarket).not.toHaveBeenCalled();
    expect(m.api.getPrice).toHaveBeenCalledTimes(2);
    expect(document.querySelectorAll('a[href^="/market/"]')).toHaveLength(2);
  });

  it('/perpetuals makes no getPerpetual calls and renders every row at once', async () => {
    m.api.listPerpetuals.mockResolvedValue([
      { contractId: 'P1', status: 'watching' },
      { contractId: 'P2', status: 'watching' },
    ]);
    m.api.getPerpetualPrice.mockResolvedValue(price);
    await render(wrap(<AllPerpetualsPage />));
    await flush();
    expect(m.api.getPerpetual).not.toHaveBeenCalled();
    expect(m.api.getPerpetualPrice).toHaveBeenCalledTimes(2);
    expect(document.querySelectorAll('a[href^="/perpetual/"]')).toHaveLength(2);
  });

  it('/perpetuals error state shows friendly copy, not raw request text', async () => {
    m.api.listPerpetuals.mockRejectedValue(new Error('Couldn\'t reach the backend: GET /perpetuals failed: 502 <html>'));
    await render(wrap(<AllPerpetualsPage />));
    await flush();
    expect(text()).not.toContain('502');
    expect(text()).not.toContain('GET /perpetuals');
    expect(text()).toContain('Please try again');
  });
});
