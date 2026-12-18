'use client';

import { use, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, messageFromApiError } from '@/lib/api';
import { useWallet } from '@/lib/wallet-provider';
import { callAsWallet } from '@/lib/freighter-wallet';
import { Card, CardBody } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { OddsBar } from '@/components/odds-bar';
import { AuthControls } from '@/components/auth-controls';
import { ResultReveal } from '@/components/result-reveal';
import {
  centsToUsd,
  statusLabel,
  stroopsToXlm,
  xlmToStroops,
  shortAddress,
  isPollableStatus,
  RESOLUTION_POLL_MS,
} from '@/lib/format';
import { estimateBuyOut, withSlippageTolerance } from '@/lib/amm';
import type { MarketStatus } from '@/lib/portfolio';
import { useNextRound } from '@/lib/use-next-round';
import { LogoMark } from '@/components/logo-mark';
import { invalidateAfterTrade, qk } from '@/lib/query-keys';

const SLIPPAGE_TOLERANCE_BPS = 200; // 2%

/**
 * Post a lifecycle event to the host page embedding this widget. Payloads
 * intentionally carry no wallet address, balance, or position size — only
 * the event name and, for trades, the side and tx hash. See the embed guide
 * for the documented schema.
 */
function postToHost(type: string, payload: Record<string, unknown> = {}) {
  if (typeof window === 'undefined' || window.parent === window) return;
  window.parent.postMessage({ type, ...payload }, '*');
}

/**
 * The embeddable version of the market detail page — meant to run inside a
 * third-party site's `<iframe>`, not as a standalone destination. Freighter
 * connects the same way here as anywhere else (it's a browser extension
 * talking to whichever page is focused, not tied to this app's origin the
 * way the old WebAuthn-based passkey flow was) — see this repo's README for
 * why the widget couldn't live on `polaris-oracle` instead.
 */
export default function EmbedMarketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { wallet, connecting, error: walletError, freighterAvailable, connectWallet } = useWallet();
  const queryClient = useQueryClient();
  const rootRef = useRef<HTMLDivElement>(null);

  const [side, setSide] = useState<'Yes' | 'No'>('Yes');
  const [amount, setAmount] = useState('10');
  const [busy, setBusy] = useState(false);
  const [txResult, setTxResult] = useState<string | null>(null);
  const [txError, setTxError] = useState<string | null>(null);
  // Manual escape hatch to the email flow — shown after a live Freighter
  // attempt fails (walletError set with no wallet yet), or forced on
  // whenever this browser/webview has no Freighter extension at all.
  const [preferEmail, setPreferEmail] = useState(false);
  const showEmailFallback = !wallet && (preferEmail || freighterAvailable === false);
  // Set when the email flow "succeeds" but the session cookie can't be used
  // from inside this iframe (third-party cookies blocked/partitioned). We
  // must not show a signed-in state that can't trade — instead point the
  // user at the main app in a new tab.
  const [emailSessionBlocked, setEmailSessionBlocked] = useState(false);
  // Relative href — same origin by definition, so server and client render
  // identical HTML (no window read, no hydration mismatch) and no-JS
  // consumers still get a working link.
  const openInPolarisHref = `/market/${id}`;

  // Report the widget's content height to the host page so it can size the
  // iframe to fit — otherwise taller states (email fallback, ResultReveal,
  // multi-line errors) clip or scroll and shorter ones leave dead space.
  // Payload is intentionally just { type, height } — no wallet/position data.
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof window === 'undefined' || window.parent === window) return;
    const post = () => {
      window.parent.postMessage({ type: 'polaris:resize', height: el.scrollHeight }, '*');
    };
    post();
    const observer = new ResizeObserver(post);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { data: market } = useQuery({
    queryKey: qk.market.detail(id),
    queryFn: () => api.getMarket(id),
    refetchInterval: (query) => (isPollableStatus(query.state.data?.status) ? RESOLUTION_POLL_MS : false),
  });
  const { data: price } = useQuery({
    queryKey: qk.market.price(id),
    queryFn: () => api.getPrice(id),
    refetchInterval: 15_000,
    enabled: market?.status === 'watching',
  });
  const { data: state } = useQuery({
    queryKey: qk.market.state(id),
    queryFn: () => api.getMarketState(id),
    // Was gated to only fetch while 'watching' — but the result moment
    // needs the resolved state (final price, pool balances) right after
    // expiry too, not just while trading is still open.
    refetchInterval: isPollableStatus(market?.status) ? RESOLUTION_POLL_MS : false,
  });
  const { data: fee } = useQuery({
    queryKey: qk.market.fee(id),
    queryFn: () => api.getFee(id),
    enabled: market?.status === 'watching',
    refetchInterval: 15_000,
  });
  const { data: position } = useQuery({
    queryKey: qk.market.position(id, wallet?.address),
    queryFn: () => api.getPosition(id, wallet!.address),
    enabled: !!wallet,
  });
  const nextRound = useNextRound(market);

  // polaris:ready — fired once the widget has mounted and initialized.
  useEffect(() => {
    postToHost('polaris:ready');
  }, []);

  // polaris:connected — fired once a wallet connects in the embed. Guarded
  // so it only fires on the transition into a connected state.
  const wasConnected = useRef(false);
  useEffect(() => {
    if (wallet && !wasConnected.current) {
      wasConnected.current = true;
      postToHost('polaris:connected');
    } else if (!wallet) {
      wasConnected.current = false;
    }
  }, [wallet]);

  // polaris:resolved — fired once the embedded market resolves.
  const wasResolved = useRef(false);
  useEffect(() => {
    if (market && market.status === 'resolved' && !wasResolved.current) {
      wasResolved.current = true;
      postToHost('polaris:resolved');
    }
  }, [market]);

  const payoutPreview = useMemo(() => {
    if (!state || !fee) return null;
    try {
      const stroops = xlmToStroops(amount);
      if (stroops <= 0n) return null;
      const bonus = estimateBuyOut(side, stroops, BigInt(state.poolYes), BigInt(state.poolNo), fee.feeBps);
      return stroopsToXlm((stroops + bonus).toString());
    } catch {
      return null;
    }
  }, [amount, side, state, fee]);

  if (!market) {
    return <div className="p-4 text-sm text-[var(--muted)]">Loading…</div>;
  }

  const isOpen = market.status === 'watching';
  const pos = position ? { yes: BigInt(position.yes), no: BigInt(position.no) } : null;
  const onChainStatus = (state?.status ?? null) as MarketStatus | null;

  async function handleTrade() {
    if (!state || !fee) return;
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
      const { txHash } = await callAsWallet(activeWallet, id, 'buy', {
        prediction: side,
        collateral_amount: stroops.toString(),
        min_shares_out: minSharesOut.toString(),
      });
      setTxResult(txHash);
      await invalidateAfterTrade(queryClient, { kind: 'market', id, address: activeWallet.address });
    } catch (err) {
      setTxError(messageFromApiError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div ref={rootRef} className="p-3">
      <Card>
        <CardBody className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <LogoMark className="h-5 w-5" />
              <span className="text-xs font-medium uppercase tracking-wide text-[var(--muted)]">
                Polaris
              </span>
            </div>
            <AuthControls />
          </div>

          <div>
            <h1 className="text-base font-semibold leading-snug">{market.question}</h1>
            <p className="mt-1 text-xs text-[var(--muted)]">
              {statusLabel(market.status)}
              {market.status === 'watching' && price ? ` · ${centsToUsd(price.yesCents)} Yes` : ''}
            </p>
          </div>

          {market.status === 'resolved' ? (
            <ResultReveal
              market={market}
              state={state ?? null}
              position={pos}
              compact
              nextRoundHref={nextRound ? `/embed/${nextRound.contractId}` : undefined}
            />
          ) : (
            <>
              {state && (
                <OddsBar
                  poolYes={BigInt(state.poolYes)}
                  poolNo={BigInt(state.poolNo)}
                />
              )}

              {isOpen ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant={side === 'Yes' ? 'primary' : 'secondary'}
                      onClick={() => setSide('Yes')}
                      disabled={busy}
                    >
                      Yes
                    </Button>
                    <Button
                      variant={side === 'No' ? 'primary' : 'secondary'}
                      onClick={() => setSide('No')}
                      disabled={busy}
                    >
                      No
                    </Button>
                  </div>

                  <label className="block text-xs text-[var(--muted)]">
                    Amount (XLM)
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[var(--border)] bg-transparent px-2 py-1.5 text-sm text-[var(--foreground)]"
                    />
                  </label>

                  {payoutPreview && (
                    <p className="text-xs text-[var(--muted)]">
                      Est. payout: {payoutPreview} XLM
                    </p>
                  )}

                  <Button className="w-full" onClick={handleTrade} disabled={busy || connecting}>
                    {busy ? 'Trading…' : `Buy ${side}`}
                  </Button>

                  {txResult && (
                    <p className="text-xs text-[var(--muted)]">Trade submitted: {shortAddress(txResult)}</p>
                  )}
                  {txError && <p className="text-xs text-red-500">{txError}</p>}

                  {showEmailFallback && (
                    <div className="space-y-2 rounded-md border border-[var(--border)] p-2">
                      <p className="text-xs text-[var(--muted)]">
                        Freighter isn&apos;t available here. Sign in with email instead.
                      </p>
                      {emailSessionBlocked ? (
                        <a
                          href={openInPolarisHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs underline"
                        >
                          Open in Polaris
                        </a>
                      ) : (
                        <Button
                          variant="secondary"
                          className="w-full"
                          onClick={() => setPreferEmail(true)}
                        >
                          Continue with email
                        </Button>
                      )}
                    </div>
                  )}

                  {walletError && !wallet && (
                    <p className="text-xs text-red-500">{walletError}</p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-[var(--muted)]">
                  Trading is closed for this market.
                </p>
              )}
            </>
          )}

          <a
            href={openInPolarisHref}
            target="_blank"
            rel="noopener noreferrer"
            className="block text-center text-xs text-[var(--muted)] underline"
          >
            Open in Polaris
          </a>
        </CardBody>
      </Card>
    </div>
  );
}
