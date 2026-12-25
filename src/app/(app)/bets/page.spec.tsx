// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PortfolioPage from './page';
import { cleanup, click, flush, render, text } from '@/test/render';

const m = vi.hoisted(() => ({
  walletCtx: {} as Record<string, unknown>,
  api: {
    listMarkets: vi.fn(),
    listPerpetuals: vi.fn(),
    getMarket: vi.fn(),
    getMarketState: vi.fn(),
    getPosition: vi.fn(),
    getPrice: vi.fn(),
    getPerpetual: vi.fn(),
    getPerpetualState: vi.fn(),
    getPerpetualPosition: vi.fn(),
    getPerpetualPrice: vi.fn(),
  },
}));

vi.mock('@/lib/api', () => ({ api: m.api }));
vi.mock('@/lib/wallet-provider', () => ({ useWallet: () => m.walletCtx }));
vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));

const XLM = 10_000_000n;
const wallet = {
  kind: 'freighter' as const,
  address: 'GABCDEFGHIJKLMNOPQRSTUVWXYZ234567ABCDEFGHIJKLMNOPQRSTUV',
};
const marketIds = Array.from({ length: 20 }, (_, i) => `CMARKET${i}`);
const held = new Set(['CMARKET3', 'CMARKET17']);

function renderPage() {
  // Same staleTime as the app's QueryProvider: it's what lets a row mounted
  // behind the gate read the gate's cached position instead of refetching.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 10_000 } } });
  const ui = (
    <QueryClientProvider client={client}>
      <PortfolioPage />
    </QueryClientProvider>
  );
  return render(ui).then((r) => ({ ...r, rerenderPage: () => r.rerender(ui) }));
}

/** The query chain is list → position → row queries → price; let it all settle. */
async function settle() {
  for (let i = 0; i < 10; i++) await flush();
}

function calledIds(fn: ReturnType<typeof vi.fn>) {
  return fn.mock.calls.map((c) => c[0] as string).sort();
}

beforeEach(() => {
  for (const fn of Object.values(m.api)) fn.mockReset();
  m.api.listMarkets.mockResolvedValue(marketIds.map((contractId) => ({ contractId })));
  m.api.listPerpetuals.mockResolvedValue([]);
  m.api.getPosition.mockImplementation(async (id: string) =>
    held.has(id) ? { yes: (5n * XLM).toString(), no: '0' } : { yes: '0', no: '0' },
  );
  m.api.getMarket.mockImplementation(async (id: string) => ({ contractId: id, strikePriceCents: '15' }));
  m.api.getMarketState.mockResolvedValue({ status: 'Open' });
  m.api.getPrice.mockResolvedValue({ yesBps: 5000, noBps: 5000 });
  m.walletCtx = { wallet, connecting: false, freighterAvailable: true, connectWallet: vi.fn() };
});
afterEach(cleanup);

describe('PortfolioPage request fan-out', () => {
  it('fetches every position but full-row data only for the 2 held markets out of 20', async () => {
    await renderPage();
    await settle();

    expect(m.api.getPosition).toHaveBeenCalledTimes(20);
    expect(calledIds(m.api.getPosition)).toEqual([...marketIds].sort());
    // The row reuses the gate's cached position (same qk key): no second fetch.
    expect(calledIds(m.api.getMarket)).toEqual([...held].sort());
    expect(calledIds(m.api.getMarketState)).toEqual([...held].sort());
    expect(calledIds(m.api.getPrice)).toEqual([...held].sort());

    const links = Array.from(document.querySelectorAll('a[href^="/market/"]')).map((a) =>
      a.getAttribute('href'),
    );
    expect(links.sort()).toEqual(['/market/CMARKET17', '/market/CMARKET3']);
  });

  it('gates perpetuals the same way', async () => {
    m.api.listMarkets.mockResolvedValue([]);
    m.api.listPerpetuals.mockResolvedValue([{ contractId: 'CPERP0' }, { contractId: 'CPERP1' }]);
    m.api.getPerpetualPosition.mockImplementation(async (id: string) =>
      id === 'CPERP1' ? { yes: '0', no: (2n * XLM).toString() } : { yes: '0', no: '0' },
    );
    m.api.getPerpetual.mockImplementation(async (id: string) => ({ contractId: id }));
    m.api.getPerpetualState.mockResolvedValue({ status: 'Open' });
    m.api.getPerpetualPrice.mockResolvedValue({ yesBps: 5000, noBps: 5000 });

    await renderPage();
    await settle();

    expect(calledIds(m.api.getPerpetualPosition)).toEqual(['CPERP0', 'CPERP1']);
    expect(calledIds(m.api.getPerpetual)).toEqual(['CPERP1']);
    expect(calledIds(m.api.getPerpetualState)).toEqual(['CPERP1']);
  });
});

describe('PortfolioPage signed out', () => {
  const connectButtons = () =>
    Array.from(document.querySelectorAll('button')).filter((b) => b.textContent?.trim() === 'Connect Wallet');

  it('shows a single Connect Wallet action that calls connectWallet', async () => {
    m.walletCtx = { ...m.walletCtx, wallet: null };
    await renderPage();

    expect(connectButtons()).toHaveLength(1);
    await click(connectButtons()[0]);
    expect(m.walletCtx.connectWallet).toHaveBeenCalledTimes(1);
    expect(text()).toMatch(/sign in with email/i);
  });

  it('switches to the positions list once the wallet connects, without a reload', async () => {
    m.walletCtx = { ...m.walletCtx, wallet: null };
    const { rerenderPage } = await renderPage();
    expect(text()).toMatch(/Connect your wallet/);

    m.walletCtx = { ...m.walletCtx, wallet };
    await rerenderPage();
    await settle();

    expect(text()).not.toMatch(/Connect your wallet/);
    expect(connectButtons()).toHaveLength(0);
    expect(document.querySelectorAll('a[href^="/market/"]')).toHaveLength(2);
  });
});
