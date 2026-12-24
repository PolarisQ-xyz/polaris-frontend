'use client';

import { useFormatStroops } from '@/lib/display-currency';

import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, messageFromApiError } from '@/lib/api';
import { useWallet } from '@/lib/wallet-provider';
import { callAsWallet } from '@/lib/freighter-wallet';
import { Card, CardBody } from '@/components/ui/card';
import { AmountInput } from '@/components/amount-input';
import { Button } from '@/components/ui/button';
import { stroopsToXlm, xlmToStroops, shortAddress } from '@/lib/format';
import { redeemableValue } from '@/lib/portfolio';
import { estimateBuyOut, exceedsPoolDepth, maxPoolDepthCollateral, withSlippageTolerance } from '@/lib/amm';
import { invalidateAfterTrade, qk } from '@/lib/query-keys';
import { feeReserveFor } from '@/lib/wallet-reserve';

/** Same floor as `TradeCard` — see its doc comment. */
const SLIPPAGE_TOLERANCE_BPS = 200;

/**
 * `polaris-perpetual`'s trading widget — deliberately a separate component
 * from `TradeCard`, not a `kind`-parameterized variant of it. The two
 * contracts share buy's mechanics exactly (same reused math, see
 * `polaris-contracts/README.md`'s "The perpetual contract"), but the
 * *trading model* is genuinely different, not just a display nicety:
 * a classic market is "bet, then wait for one resolution event" (hence
 * `TradeCard`'s `ResultReveal`/`rolloverFromMarketId`/"next round" concepts
 * — none of which exist here, since a perpetual never resolves to a
 * winner) versus this contract's "hold a continuously-tradeable position
 * until `terminate()`" — which is why this only ever offers Buy + a
 * post-`terminate` Redeem, not a win/lose framing. Forking here isn't the
 * anti-pattern `TradeCard`'s own doc comment warns about (that was two
 * *pages* duplicating the *same* betting flow) — this is one flow used by
 * one page family, for a materially different contract.
 */
export function PerpetualTradeCard({
  perpetualId,
  className,
  bodyClassName,
}: {
  perpetualId: string;
  className?: string;
  bodyClassName?: string;
}) {
  const { wallet, connecting, error: walletError, connectWallet } = useWallet();
  const queryClient = useQueryClient();

  const [side, setSide] = useState<'Yes' | 'No'>('Yes');
  const formatStroops = useFormatStroops();
  const [amount, setAmount] = useState('10');
  const [busy, setBusy] = useState(false);
  const [txResult, setTxResult] = useState<string | null>(null);
  const [txError, setTxError] = useState<string | null>(null);

  const { data: perpetual } = useQuery({
    queryKey: qk.perpetual.detail(perpetualId),
    queryFn: () => api.getPerpetual(perpetualId),
  });
  const { data: state } = useQuery({
    queryKey: qk.perpetual.state(perpetualId),
    queryFn: () => api.getPerpetualState(perpetualId),
    // No settle-style resolution event to poll toward — only worth
    // refreshing while a `terminate` might land, same cadence as price/fee
    // below, and only while still open.
    refetchInterval: perpetual?.status === 'watching' ? 15_000 : false,
  });
  const { data: fee } = useQuery({
    queryKey: qk.perpetual.fee(perpetualId),
    queryFn: () => api.getPerpetualFee(perpetualId),
    enabled: perpetual?.status === 'watching',
    refetchInterval: 15_000,
  });
  const { data: position } = useQuery({
    queryKey: qk.perpetual.position(perpetualId, wallet?.address),
    queryFn: () => api.getPerpetualPosition(perpetualId, wallet!.address),
    enabled: !!wallet,
  });
  // Shared balance query — same key as `auth-controls.tsx`, so this reads
  // the already-fetched value instead of issuing a second request.
  const { data: balance } = useQuery({
    queryKey: qk.wallet.balance(wallet?.address),
    queryFn: () => api.getBalance(wallet!.address),
    enabled: !!wallet,
  });

  // Computed once here and reused by both the preview and `handleTrade` so
  // the displayed "minimum if price moves" is exactly the `min_shares_out`
  // actually submitted.
  const preview = useMemo(() => {
    if (!state || !fee) return null;
    try {
      const stroops = xlmToStroops(amount);
      if (stroops <= 0n) return null;
      const estimate = estimateBuyOut(side, stroops, BigInt(state.poolYes), BigInt(state.poolNo), fee.feeBps);
      const minSharesOut = withSlippageTolerance(estimate, SLIPPAGE_TOLERANCE_BPS);
      return {
        payout: stroops + estimate,
        minSharesOut,
      };
    } catch {
      return null;
    }
  }, [amount, side, state, fee]);

  // Preflight: never open a signing prompt for an amount the wallet can't
  // cover. Freighter wallets also need headroom for their own network fee,
  // so reserve a small buffer on top of the trade amount. `walletKind` is
  // read out first so the memo depends on a plain value: the React Compiler
  // can't preserve a manual dependency on `wallet?.kind` (#294).
  const walletKind = wallet?.kind;
  const insufficientBalance = useMemo(() => {
    if (!balance) return false;
    try {
      const stroops = xlmToStroops(amount);
      if (stroops <= 0n) return false;
      const reserve = feeReserveFor(walletKind);
      return stroops + reserve > BigInt(balance.balanceStroops);
    } catch {
      return false;
    }
  }, [amount, balance, walletKind]);

  // Pool-depth preflight: the contract reverts any buy whose bonus shares
  // reach half the output reserve, so disable Buy and show the largest
  // accepted amount for this pool instead of letting the user sign a revert.
  const poolDepthMaxStroops = useMemo(() => {
    if (!state || !fee) return null;
    try {
      const stroops = xlmToStroops(amount);
      if (stroops <= 0n) return null;
      const poolYes = BigInt(state.poolYes);
      const poolNo = BigInt(state.poolNo);
      if (!exceedsPoolDepth(side, stroops, poolYes, poolNo, fee.feeBps)) return null;
      return maxPoolDepthCollateral(side, poolYes, poolNo, fee.feeBps);
    } catch {
      return null;
    }
  }, [amount, side, state, fee]);
  const exceedsDepth = poolDepthMaxStroops !== null;

  if (!perpetual) {
    return (
      <Card className={className}>
        <CardBody className={bodyClassName}>
          <p className="text-sm text-[var(--muted)]">Loading…</p>
        </CardBody>
      </Card>
    );
  }
  if (!perpetual) {
    return (
      <Card className={className}>
        <CardBody className={bodyClassName}>
          <p className="text-sm text-[var(--muted)]">Perpetual unavailable.</p>
        </CardBody>
      </Card>
    );
  }

  const isOpen = perpetual.status === 'watching';

  async function handleTrade() {
    if (!state || !fee) return;
    if (insufficientBalance || exceedsDepth) return;
    setTxError(null);
    setTxResult(null);

    let activeWallet = wallet;
    if (!activeWallet) {
      activeWallet = await connectWallet();
      if (!activeWallet) return;
    }

    setBusy(true);
    try {
      const stroops = xlmToStroops(amount);
      const estimate = estimateBuyOut(side, stroops, BigInt(state.poolYes), BigInt(state.poolNo), fee.feeBps);
      const minSharesOut = withSlippageTolerance(estimate, SLIPPAGE_TOLERANCE_BPS);
      const { txHash } = await callAsWallet(
        activeWallet,
        perpetualId,
        'buy',
        { prediction: side, collateral_amount: stroops.toString(), min_shares_out: minSharesOut.toString() },
        'perpetual',
      );
      setTxResult(txHash);
      await invalidateAfterTrade(queryClient, { kind: 'perpetual', id: perpetualId, address: activeWallet.address });
    } catch (err) {
      setTxError(messageFromApiError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleRedeem() {
    if (!wallet) return;
    setBusy(true);
    setTxError(null);
    setTxResult(null);
    try {
      const { txHash } = await callAsWallet(wallet, perpetualId, 'redeem', {}, 'perpetual');
      setTxResult(txHash);
      await invalidateAfterTrade(queryClient, { kind: 'perpetual', id: perpetualId, address: wallet.address });
    } catch (err) {
      setTxError(messageFromApiError(err));
    } finally {
      setBusy(false);
    }
  }

  function handleSideChange(next: 'Yes' | 'No') {
    setSide(next);
    setTxResult(null);
    setTxError(null);
  }

  function handleAmountChange(next: string) {
    setAmount(next);
    setTxResult(null);
    setTxError(null);
  }

  const pos = position ? { yes: BigInt(position.yes), no: BigInt(position.no) } : null;
  // `Terminated`'s payout is the exact same 0.5-collateral-per-complementary-pair
  // formula as a classic market's `Cancelled` — same reused math (see
  // `polaris-contracts/README.md`'s "The perpetual contract") — so
  // `redeemableValue` (which only knows the classic-market status union)
  // is called with `'Cancelled'` here as the equivalent case, not a new
  // parallel implementation of the same formula.
  const canRedeem = pos && !isOpen && redeemableValue('Cancelled', pos) > 0n;

  return (
    <Card className={className}>
      <CardBody className={bodyClassName}>
        {!isOpen ? (
          <div className="space-y-3">
            {pos && (pos.yes > 0n || pos.no > 0n) ? (
              <p className="text-sm text-[var(--muted)]">
                This market has been terminated. Every position pays 0.5 XLM per share, regardless of side.
              </p>
            ) : (
              <p className="text-sm text-[var(--muted)]">Trading is closed.</p>
            )}
            {canRedeem && (
              <Button className="w-full" onClick={handleRedeem} disabled={busy}>
                {busy ? 'Redeeming…' : 'Redeem'}
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Button variant={side === 'Yes' ? 'yes' : 'outline'} onClick={() => handleSideChange('Yes')}>
                YES
              </Button>
              <Button variant={side === 'No' ? 'no' : 'outline'} onClick={() => handleSideChange('No')}>
                NO
              </Button>
            </div>
            <label className="block text-xs font-medium text-[var(--muted)]">
              Amount (XLM)
              <AmountInput
                className="mt-1 h-10 w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 text-sm"
                value={amount}
                onChange={(e) => handleAmountChange(e.target.value)}
                inputMode="decimal"
              />
            </label>

            <div className="rounded-lg bg-[var(--surface-2)] px-3 py-2.5 text-sm">
              {preview ? (
                <>
                  You get <span className="font-semibold">{formatStroops(preview.payout)}</span> of {side.toUpperCase()}{' '}
                  <span className="text-[var(--faint)]">(you stake {amount || '0'} XLM)</span>
                </>
              ) : (
                <span className="text-[var(--faint)]">Enter an amount to preview your payout.</span>
              )}
            </div>

            {insufficientBalance && balance && (
              <p className="text-xs text-[var(--no)]">
                Insufficient balance (you have {formatStroops(balance.balanceStroops)})
              </p>
            )}

            {exceedsDepth && poolDepthMaxStroops !== null && (
              <p className="text-xs text-[var(--no)]">
                Max for this pool is ~{stroopsToXlm(poolDepthMaxStroops.toString())} XLM
              </p>
            )}

            <Button
              className="w-full"
              onClick={handleTrade}
              disabled={busy || connecting || insufficientBalance || exceedsDepth}
            >
              {busy ? 'Confirming…' : connecting ? 'Connecting…' : `Buy ${side}`}
            </Button>
            {walletError && <p className="text-xs text-[var(--no)]">{walletError}</p>}
            {txError && <p className="text-xs text-[var(--no)]">{txError}</p>}
            {txResult && (
              <p className="text-xs text-[var(--muted)]">
                Confirmed: <span className="font-mono">{shortAddress(txResult)}</span>
              </p>
            )}
          </div>
        )}
        {/* #255: same footer as TradeCard, open or terminated, when a side is non-zero. */}
        {pos && (pos.yes > 0n || pos.no > 0n) && (
          <div className="mt-4 border-t border-[var(--line)] pt-3 text-xs text-[var(--muted)]">
            Your position: {stroopsToXlm(pos.yes.toString())} YES / {stroopsToXlm(pos.no.toString())} NO
          </div>
        )}
      </CardBody>
    </Card>
  );
}
