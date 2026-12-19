// @vitest-environment jsdom
import { act } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@/lib/test-utils/render-hook';
import { estimateBuyOut, withSlippageTolerance } from '@/lib/amm';
import { stroopsToXlm, xlmToStroops } from '@/lib/format';

const callAsWallet = vi.fn();
const invalidateQueries = vi.fn();
const connectWallet = vi.fn();
let wallet: { kind: string; address: string } | null = null;

vi.mock('@/lib/wallet-provider', () => ({
  useWallet: () => ({ wallet, connectWallet }),
}));

vi.mock('@/lib/freighter-wallet', () => ({
  callAsWallet: (...args: unknown[]) => callAsWallet(...args),
}));

vi.mock('@/lib/api', () => ({
  messageFromApiError: (err: unknown) => (err as Error).message,
}));

const WALLET = { kind: 'freighter', address: 'GWALLET' };
const STATE = { poolYes: '500000000', poolNo: '300000000' };
const FEE = { feeBps: 100 };
const args = { contractId: 'market-1', kind: 'buy', state: STATE, fee: FEE };

function quote(amountXlm: string) {
  const stroops = xlmToStroops(amountXlm);
  const bonus = estimateBuyOut('Yes', stroops, BigInt(STATE.poolYes), BigInt(STATE.poolNo), FEE.feeBps);
  return {
    stroops,
    preview: stroopsToXlm((stroops + bonus).toString()),
    floor: withSlippageTolerance(bonus, SLIPPAGE_TOLERANCE_BPS),
  };
}

// Keep the real QueryClient/Provider (render-hook needs them); only spy on
// invalidation.
vi.mock("@tanstack/react-query", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-query")>()),
  useQueryClient: () => ({ invalidateQueries }),
}));

import { useBuyFlow, SLIPPAGE_TOLERANCE_BPS } from "./use-buy-flow";

describe("useBuyFlow", () => {
  beforeEach(() => {
    callAsWallet.mockReset();
    invalidateQueries.mockReset();
    connectWallet.mockReset();
    wallet = null;
  });

  it('exposes default state', () => {
    const { result } = renderHook(() => useBuyFlow(args));
    expect(result.current.side).toBe('Yes');
    expect(result.current.amount).toBe('10');
    expect(result.current.busy).toBe(false);
    expect(result.current.txResult).toBeNull();
    expect(result.current.txError).toBeNull();
  });

  it('computes preview and minSharesOut from amount and fee', () => {
    const { result } = renderHook(() => useBuyFlow(args));
    act(() => result.current.setAmount('1000'));
    const expected = quote('1000');
    expect(result.current.preview).toBe(expected.preview);
    expect(result.current.minSharesOut).toBe(expected.floor);
  });

  it('connects on demand, estimates, applies slippage floor, calls wallet, invalidates', async () => {
    connectWallet.mockResolvedValue(WALLET);
    callAsWallet.mockResolvedValue({ txHash: '0xabc' });

    const { result } = renderHook(() => useBuyFlow(args));
    act(() => result.current.setAmount('1000'));

    await act(async () => {
      await result.current.buy();
    });

    const expected = quote('1000');
    expect(connectWallet).toHaveBeenCalled();
    expect(callAsWallet).toHaveBeenCalledWith(WALLET, 'market-1', 'buy', {
      prediction: 'Yes',
      collateral_amount: expected.stroops.toString(),
      min_shares_out: expected.floor.toString(),
    });
    expect(invalidateQueries).toHaveBeenCalled();
    await waitFor(() => expect(result.current.txResult).toBe('0xabc'));
    expect(result.current.busy).toBe(false);
  });

  it('captures errors into txError and clears busy', async () => {
    wallet = WALLET;
    callAsWallet.mockRejectedValue(new Error('boom'));

    const { result } = renderHook(() => useBuyFlow(args));
    act(() => result.current.setAmount('1000'));

    await act(async () => {
      await result.current.buy();
    });

    expect(result.current.txError).toBe('boom');
    expect(result.current.busy).toBe(false);
    expect(invalidateQueries).not.toHaveBeenCalled();
  });

  it('does nothing when state or fee has not loaded', async () => {
    wallet = WALLET;
    const { result } = renderHook(() => useBuyFlow({ ...args, state: null }));
    await act(async () => {
      await result.current.buy();
    });
    expect(result.current.preview).toBeNull();
    expect(callAsWallet).not.toHaveBeenCalled();
    expect(connectWallet).not.toHaveBeenCalled();
  });
});
