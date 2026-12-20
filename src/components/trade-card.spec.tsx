// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { byText, cleanup, click, flush, render, type } from '@/test/render';
import { estimateBuyOut, withSlippageTolerance } from '@/lib/amm';

vi.mock('@/lib/wallet-provider', () => ({ useWallet: vi.fn() }));
vi.mock('@/lib/freighter-wallet', () => ({
  callAsWallet: vi.fn(),
  UserCancelledError: class UserCancelledError extends Error {
    constructor(message = 'Cancelled.') {
      super(message);
      this.name = 'UserCancelledError';
    }
  },
}));
vi.mock('@/lib/use-next-round', () => ({ useNextRound: () => undefined }));
vi.mock('@/components/result-reveal', () => ({ ResultReveal: () => null }));
vi.mock('@/lib/api', () => ({
  api: { getMarket: vi.fn(), getMarketState: vi.fn(), getFee: vi.fn(), getPosition: vi.fn() },
  messageFromApiError: (err: unknown) => (err as Error).message,
}));

import { api } from '@/lib/api';
import { useWallet } from '@/lib/wallet-provider';
import { callAsWallet, UserCancelledError } from '@/lib/freighter-wallet';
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

/** Mounts and lets the dependent query chain (market → fee/state/rollover) settle. */
async function mount(props: Partial<Parameters<typeof TradeCard>[0]> = {}) {
  const result = await render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <TradeCard marketId="MKT" {...props} />
    </QueryClientProvider>,
  );
  for (let i = 0; i < 4; i++) await flush();
  return result;
}

const expectedBuyArgs = {
  prediction: 'Yes',
  collateral_amount: STAKE.toString(),
  min_shares_out: withSlippageTolerance(estimateBuyOut('Yes', STAKE, POOL_YES, POOL_NO, FEE_BPS), 200).toString(),
};

beforeEach(() => {
  // OLD is a genuine predecessor of MKT: same feed, already closed, created earlier.
  vi.mocked(api.getMarket).mockImplementation(async (id: string) =>
    (id === 'OLD'
      ? { contractId: 'OLD', status: 'settled', feedId: 1, createdAt: 1 }
      : { contractId: id, status: 'watching', feedId: 1, createdAt: 2 }) as never,
  );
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
  it('redeems the predecessor, then buys the redeemed amount, in that order', async () => {
    setWallet(WALLET);
    vi.mocked(api.getPosition).mockImplementation(async (id: string) =>
      (id === 'OLD' ? { yes: STAKE.toString(), no: '0' } : { yes: '0', no: '0' }) as never,
    );
    const { container } = await mount({ rolloverFromMarketId: 'OLD' });
    await flush();
    await click(byText(container, 'Buy Yes'));
    await flush();
    expect(vi.mocked(callAsWallet).mock.calls).toEqual([
      [WALLET, 'OLD', 'redeem', {}],
      [WALLET, 'MKT', 'buy', expectedBuyArgs],
    ]);
  });

  it('ignores a rolloverFrom that is not a closed predecessor on the same feed', async () => {
    setWallet(WALLET);
    vi.mocked(api.getMarket).mockImplementation(async (id: string) =>
      (id === 'OLD'
        ? { contractId: 'OLD', status: 'settled', feedId: 2, createdAt: 1 }
        : { contractId: id, status: 'watching', feedId: 1, createdAt: 2 }) as never,
    );
    vi.mocked(api.getPosition).mockImplementation(async (id: string) =>
      (id === 'OLD' ? { yes: STAKE.toString(), no: '0' } : { yes: '0', no: '0' }) as never,
    );
    const { container } = await mount({ rolloverFromMarketId: 'OLD' });
    await flush();
    await click(byText(container, 'Buy Yes'));
    await flush();
    expect(vi.mocked(callAsWallet).mock.calls).toEqual([[WALLET, 'MKT', 'buy', expectedBuyArgs]]);
  });
});

describe('TradeCard declined signature (#284)', () => {
  const CANCELLED = 'Signing cancelled — nothing was sent.';

  it('buy: shows a neutral cancelled line, no error, and re-enables Buy', async () => {
    setWallet(WALLET);
    vi.mocked(callAsWallet).mockRejectedValue(new UserCancelledError());
    const { container } = await mount();
    await flush();
    await click(byText(container, 'Buy Yes'));
    await flush();

    const line = byText(container, CANCELLED);
    expect(line).not.toBeNull();
    expect(line!.className).toContain('text-[var(--muted)]');
    expect(line!.className).not.toContain('text-[var(--no)]');
    expect(container.textContent).not.toContain('Cancelled.');
    expect((byText(container, 'Buy Yes') as HTMLButtonElement).disabled).toBe(false);
  });

  it('buy: changing side or amount hides the cancelled line', async () => {
    setWallet(WALLET);
    vi.mocked(callAsWallet).mockRejectedValue(new UserCancelledError());
    const { container } = await mount();
    await flush();

    await click(byText(container, 'Buy Yes'));
    await flush();
    expect(byText(container, CANCELLED)).not.toBeNull();
    await click(byText(container, 'NO'));
    expect(byText(container, CANCELLED)).toBeNull();

    await click(byText(container, 'Buy No'));
    await flush();
    expect(byText(container, CANCELLED)).not.toBeNull();
    await type(container.querySelector('input'), '5');
    expect(byText(container, CANCELLED)).toBeNull();
  });

  it('buy: any other failure is still shown as an error', async () => {
    setWallet(WALLET);
    vi.mocked(callAsWallet).mockRejectedValue(new Error('pool too shallow'));
    const { container } = await mount();
    await flush();
    await click(byText(container, 'Buy Yes'));
    await flush();
    expect(byText(container, 'pool too shallow')?.className).toContain('text-[var(--no)]');
    expect(byText(container, CANCELLED)).toBeNull();
  });

  it('redeem: shows the neutral cancelled line and re-enables Redeem', async () => {
    setWallet(WALLET);
    vi.mocked(api.getMarket).mockResolvedValue({ contractId: 'MKT', status: 'settled' } as never);
    vi.mocked(api.getMarketState).mockResolvedValue({ status: 'ResolvedYes', poolYes: '0', poolNo: '0' } as never);
    vi.mocked(api.getPosition).mockResolvedValue({ yes: '50000000', no: '0' } as never);
    vi.mocked(callAsWallet).mockRejectedValue(new UserCancelledError());
    const { container } = await mount();
    await flush();
    await click(byText(container, 'Redeem'));
    await flush();

    expect(byText(container, CANCELLED)?.className).toContain('text-[var(--muted)]');
    expect(container.textContent).not.toContain('Cancelled.');
    expect((byText(container, 'Redeem') as HTMLButtonElement).disabled).toBe(false);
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
