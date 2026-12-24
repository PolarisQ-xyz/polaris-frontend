// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from 'react';
import { byText, cleanup, click, flush, render } from '@/test/render';
import { buyQuote, estimateBuyOut, withSlippageTolerance } from '@/lib/amm';
import { stroopsToXlm } from '@/lib/format';

vi.mock('@/lib/wallet-provider', () => ({ useWallet: vi.fn() }));
vi.mock('@/lib/freighter-wallet', () => ({ callAsWallet: vi.fn() }));
vi.mock('@/lib/use-next-round', () => ({ useNextRound: () => undefined }));
vi.mock('@/components/result-reveal', () => ({ ResultReveal: () => null }));
vi.mock('@/lib/api', () => ({
  api: { getMarket: vi.fn(), getMarketState: vi.fn(), getFee: vi.fn(), getPosition: vi.fn(), getBalance: vi.fn() },
  messageFromApiError: (err: unknown) => (err as Error).message,
}));

import { api } from '@/lib/api';
import { useWallet } from '@/lib/wallet-provider';
import { callAsWallet } from '@/lib/freighter-wallet';
import { TradeCard } from './trade-card';

const WALLET = { kind: 'freighter', address: 'GWALLET' } as const;
const POOL_YES = 500_000_000n;
const POOL_NO = 300_000_000n;
const FEE_BPS = 100;
const STAKE = 100_000_000n; // the default 10 XLM in stroops

let connectWallet: ReturnType<typeof vi.fn>;
function setWallet(wallet: typeof WALLET | null) {
  connectWallet = vi.fn();
  vi.mocked(useWallet).mockImplementation(() => ({ wallet, connecting: false, error: null, connectWallet }) as never);
}

const mount = (props: Partial<Parameters<typeof TradeCard>[0]> = {}) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <TradeCard marketId="MKT" {...props} />
    </QueryClientProvider>,
  );

const expectedBuyArgs = {
  prediction: 'Yes',
  collateral_amount: STAKE.toString(),
  min_shares_out: withSlippageTolerance(estimateBuyOut('Yes', STAKE, POOL_YES, POOL_NO, FEE_BPS), 200).toString(),
};

beforeEach(() => {
  vi.mocked(api.getMarket).mockResolvedValue({ status: 'watching', expiry: Math.floor(Date.now() / 1000) + 3600 } as never);
  vi.mocked(api.getMarketState).mockImplementation(async (id: string) =>
    (id === 'OLD'
      ? { status: 'ResolvedYes', poolYes: '0', poolNo: '0' }
      : { status: 'Open', poolYes: POOL_YES.toString(), poolNo: POOL_NO.toString() }) as never,
  );
  vi.mocked(api.getFee).mockResolvedValue({ feeBps: FEE_BPS } as never);
  vi.mocked(api.getPosition).mockResolvedValue({ yes: '0', no: '0' } as never);
  vi.mocked(callAsWallet).mockResolvedValue({ txHash: 'TXHASH' } as never);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('TradeCard buy', () => {
  it('renders with a connected wallet and a { balanceStroops } balance that covers the amount (#250)', async () => {
    setWallet(WALLET);
    // 20 XLM covers the default 10 XLM plus the Freighter fee reserve.
    vi.mocked(api.getBalance).mockResolvedValue({ balanceStroops: '200000000' } as never);
    const { container } = await mount();
    await flush();
    const buy = byText(container, 'Buy Yes') as HTMLButtonElement;
    expect(buy).not.toBeNull();
    expect(buy.disabled).toBe(false);
    expect(container.textContent).not.toContain('Insufficient balance');
  });

  it('blocks Buy when the amount is above the stroop balance (#250)', async () => {
    setWallet(WALLET);
    vi.mocked(api.getBalance).mockResolvedValue({ balanceStroops: '50000000' } as never); // 5 XLM < 10 XLM
    const { container } = await mount();
    await flush();
    const buy = byText(container, 'Buy Yes') as HTMLButtonElement;
    expect(buy.disabled).toBe(true);
    expect(container.textContent).toMatch(/Insufficient balance \(you have 5(\.0+)? XLM\)/);
    await click(buy);
    expect(callAsWallet).not.toHaveBeenCalled();
  });

  it('keeps the Freighter fee reserve and clears the message when the amount is reduced (#251)', async () => {
    setWallet(WALLET);
    // 10.2 XLM: covers the 10 XLM amount but not amount + the 0.5 XLM reserve.
    vi.mocked(api.getBalance).mockResolvedValue({ balanceStroops: '102000000' } as never);
    const { container } = await mount();
    await flush();
    const buy = () => byText(container, 'Buy Yes') as HTMLButtonElement;
    expect(buy().disabled).toBe(true);
    expect(container.textContent).toMatch(/Insufficient balance \(you have 10\.2/);

    const input = container.querySelector('input[inputmode="decimal"]') as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      setter.call(input, '1');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await flush();
    expect(container.textContent).not.toContain('Insufficient balance');
    expect(buy().disabled).toBe(false);
  });

  it('sends the exact collateral_amount and slippage-floored min_shares_out', async () => {
    setWallet(WALLET);
    const { container } = await mount();
    await flush();
    await click(byText(container, 'Buy Yes'));
    await flush();
    expect(callAsWallet).toHaveBeenCalledTimes(1);
    expect(callAsWallet).toHaveBeenCalledWith(WALLET, 'MKT', 'buy', expectedBuyArgs);
  });

  it('with no wallet, connects first and then buys with the returned wallet', async () => {
    setWallet(null);
    const { container } = await mount();
    connectWallet.mockResolvedValue(WALLET);
    await flush();
    await click(byText(container, 'Buy Yes'));
    await flush();
    expect(connectWallet).toHaveBeenCalled();
    expect(callAsWallet).toHaveBeenCalledWith(WALLET, 'MKT', 'buy', expectedBuyArgs);
  });

  it('aborts without calling the contract when connectWallet returns null', async () => {
    setWallet(null);
    const { container } = await mount();
    connectWallet.mockResolvedValue(null);
    await flush();
    await click(byText(container, 'Buy Yes'));
    await flush();
    expect(connectWallet).toHaveBeenCalled();
    expect(callAsWallet).not.toHaveBeenCalled();
  });
});

describe('TradeCard rollover', () => {
  const CURRENT = { contractId: 'MKT', feedId: 7, status: 'watching', createdAt: 2_000 };
  const PREDECESSOR = { contractId: 'OLD', feedId: 7, status: 'settled', createdAt: 1_000 };
  const withPredecessor = (predecessor: Record<string, unknown>) =>
    vi.mocked(api.getMarket).mockImplementation(async (id: string) =>
      (id === 'OLD' ? predecessor : CURRENT) as never,
    );
  const oldPositionWins = () =>
    vi.mocked(api.getPosition).mockImplementation(async (id: string) =>
      (id === 'OLD' ? { yes: STAKE.toString(), no: '0' } : { yes: '0', no: '0' }) as never,
    );

  it.each([
    ['a different feed', { ...PREDECESSOR, feedId: 8 }],
    ['a newer createdAt', { ...PREDECESSOR, createdAt: 3_000 }],
    ['a market still open', { ...PREDECESSOR, status: 'watching' }],
  ])('ignores a crafted rolloverFrom on %s: no redeem, only the buy', async (_why, predecessor) => {
    setWallet(WALLET);
    withPredecessor(predecessor);
    oldPositionWins();
    const { container } = await mount({ rolloverFromMarketId: 'OLD' });
    await flush();
    await click(byText(container, 'Buy Yes'));
    await flush();
    expect(vi.mocked(callAsWallet).mock.calls.map((c) => c[2])).toEqual(['buy']);
    expect(api.getPosition).not.toHaveBeenCalledWith('OLD', expect.anything());
  });

  it('redeems the predecessor, then buys the redeemed amount, in that order', async () => {
    setWallet(WALLET);
    withPredecessor(PREDECESSOR);
    oldPositionWins();
    const { container } = await mount({ rolloverFromMarketId: 'OLD' });
    await flush();
    await click(byText(container, 'Buy Yes'));
    await flush();
    expect(vi.mocked(callAsWallet).mock.calls).toEqual([
      [WALLET, 'OLD', 'redeem', {}],
      [WALLET, 'MKT', 'buy', expectedBuyArgs],
    ]);
  });
});

describe('TradeCard redeem', () => {
  beforeEach(() => {
    vi.mocked(api.getMarket).mockResolvedValue({ status: 'resolved' } as never);
    vi.mocked(api.getMarketState).mockResolvedValue({ status: 'ResolvedYes', poolYes: '0', poolNo: '0' } as never);
  });

  it('shows Redeem when redeemableValue > 0 and calls redeem with exact args', async () => {
    setWallet(WALLET);
    vi.mocked(api.getPosition).mockResolvedValue({ yes: '50000000', no: '0' } as never);
    const { container } = await mount();
    await flush();
    await click(byText(container, 'Redeem'));
    await flush();
    expect(callAsWallet).toHaveBeenCalledWith(WALLET, 'MKT', 'redeem', {});
  });

  it('hides Redeem when the position is on the losing side', async () => {
    setWallet(WALLET);
    vi.mocked(api.getPosition).mockResolvedValue({ yes: '0', no: '50000000' } as never);
    const { container } = await mount();
    await flush();
    expect(byText(container, 'Redeem')).toBeNull();
  });
});

describe('TradeCard payout preview (#249)', () => {
  it('renders the payout and the slippage minimum as text, without a React child error', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    setWallet(WALLET);
    const { container } = await mount();
    // The preview needs the market, state and fee queries; under a loaded test run they can
    // take a few ticks to settle.
    for (let i = 0; i < 20 && !(container.textContent ?? '').includes('You get'); i++) await flush();
    const quote = buyQuote('Yes', STAKE, { poolYes: POOL_YES, poolNo: POOL_NO }, FEE_BPS);
    const text = container.textContent ?? '';
    expect(text).toMatch(/You get .+ if YES\s*wins/);
    expect(text).toContain('At least');
    expect(text).toContain(stroopsToXlm(quote.minReceived.toString()).split('.')[0]);
    expect(text).not.toContain('[object Object]');
    expect(
      consoleError.mock.calls.some((args) => String(args[0]).includes('Objects are not valid as a React child')),
    ).toBe(false);
    consoleError.mockRestore();
  });
});
