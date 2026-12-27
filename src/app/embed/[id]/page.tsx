'use client';

import { use } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, errorStatus } from '@/lib/api';
import { useWallet } from '@/lib/wallet-provider';
import { Card, CardBody } from '@/components/ui/card';
import { ErrorState, Loading, Skeleton } from '@/components/ui/feedback';
import { OddsBar } from '@/components/odds-bar';
import { ResultReveal } from '@/components/result-reveal';
import { PositionLine, TradeFormSkeleton } from '@/components/trade-card';
import { TradeForm, TradeStatus } from '@/components/trade-form';
import { centsToUsd, formatCountdown, isPollableStatus, RESOLUTION_POLL_MS } from '@/lib/format';
import { redeemableValue, type MarketStatus } from '@/lib/portfolio';
import { isTradable } from '@/lib/rank-markets';
import { useNextRound } from '@/lib/use-next-round';
import { useNow } from '@/lib/use-now';
import { useTrade } from '@/lib/use-trade';

/**
 * The embeddable version of the market detail page — meant to run inside a
 * third-party site's `<iframe>`, not as a standalone destination. Same
 * origin as the rest of this app (see the root layout / next.config.ts),
 * which is what actually matters here: WebAuthn's relying-party id is tied
 * to the document's origin, so a passkey registered in the flagship app is
 * only usable inside this iframe *because* both are served from the same
 * place — see this repo's README for why the widget couldn't live on
 * `polaris-oracle` instead without breaking that.
 *
 * Browsers give a framed page its own empty storage, so a visitor signed in
 * on the main site isn't signed in here. "Sign in" with their passkey finds
 * the same wallet through the backend.
 *
 * The page around this one is untrusted: `alwaysConfirm` puts a review step
 * showing side, amount and payout in front of every trade.
 *
 * The embedding page's `<iframe>` tag MUST include
 * `allow="publickey-credentials-get *; publickey-credentials-create *"` or
 * every passkey prompt in here silently fails — see the "Get embed code"
 * button on the full market page, which generates a snippet with this
 * already set.
 */
export default function EmbedMarketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { wallet } = useWallet();
  const trade = useTrade('market');
  const now = useNow();

  const marketQuery = useQuery({
    queryKey: ['market', id],
    queryFn: () => api.getMarket(id),
    refetchInterval: (query) => (isPollableStatus(query.state.data?.status) ? RESOLUTION_POLL_MS : false),
  });
  const market = marketQuery.data;
  const open = !!market && isTradable(market, now);
  const { data: price } = useQuery({
    queryKey: ['price', id],
    queryFn: () => api.getPrice(id),
    refetchInterval: 15_000,
    enabled: open,
  });
  const stateQuery = useQuery({
    queryKey: ['state', id],
    queryFn: () => api.getMarketState(id),
    // Not only while open: the result needs the resolved state too.
    refetchInterval: isPollableStatus(market?.status) ? RESOLUTION_POLL_MS : false,
  });
  const feeQuery = useQuery({
    queryKey: ['fee', id],
    queryFn: () => api.getFee(id),
    enabled: open,
    refetchInterval: 15_000,
  });
  const { data: position } = useQuery({
    queryKey: ['position', id, wallet?.address],
    queryFn: () => api.getPosition(id, wallet!.address),
    enabled: !!wallet,
    refetchInterval: open ? 30_000 : false,
  });
  const nextRound = useNextRound(market);

  const failed = [marketQuery, stateQuery, feeQuery].filter((q) => q.isError && !q.data);
  if (failed.length > 0) {
    const missing = [400, 404].includes(errorStatus(marketQuery.error) ?? 0);
    return (
      <main className="p-3">
        <ErrorState
          title={missing ? "This market doesn't exist" : "Couldn't load this market"}
          onRetry={() => failed.forEach((q) => void q.refetch())}
          retrying={failed.some((q) => q.isFetching)}
        />
      </main>
    );
  }

  const state = stateQuery.data;
  if (!market || !state || (open && !feeQuery.data)) {
    return (
      <main className="p-3">
        <Card>
          <CardBody className="space-y-3 p-4">
            <Loading label="Loading market">
              <Skeleton className="h-6 w-2/3" />
            </Loading>
            <TradeFormSkeleton />
          </CardBody>
        </Card>
      </main>
    );
  }

  const pos = position ? { yes: BigInt(position.yes), no: BigInt(position.no) } : null;
  const holds = !!pos && (pos.yes > 0n || pos.no > 0n);
  const outcome: MarketStatus | null = state.status === 'Open' ? null : state.status;

  return (
    <main className="p-3">
      <Card>
        <CardBody className="space-y-3 p-4">
          <div className="flex items-center justify-between text-xs text-[var(--muted)]">
            <a
              href={`/market/${id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-11 items-center gap-1.5 font-semibold hover:text-[var(--accent-ink)]"
            >
              <span
                aria-hidden
                className="flex h-4 w-4 items-center justify-center rounded text-[9px] text-white"
                style={{ background: 'linear-gradient(135deg, #5b4fe0, #8b7bff)' }}
              >
                ◈
              </span>
              Polaris
            </a>
            <span>{open ? `closes in ${formatCountdown(market.expiry, now)}` : 'closed'}</span>
          </div>

          <h1 className="text-sm font-semibold leading-snug">
            Will XLM be at or above {centsToUsd(market.strikePriceCents)} when this closes?
          </h1>

          {price && open && <OddsBar yesBps={price.yesBps} noBps={price.noBps} />}

          {open && !outcome ? (
            <TradeForm
              kind="market"
              contractId={id}
              poolYes={BigInt(state.poolYes)}
              poolNo={BigInt(state.poolNo)}
              feeBps={feeQuery.data!.feeBps}
              position={pos}
              trade={trade}
              alwaysConfirm
            />
          ) : outcome && holds ? (
            <>
              <ResultReveal
                status={outcome}
                position={pos}
                compact
                nextRoundHref={nextRound ? `/embed/${nextRound.contractId}` : undefined}
              />
              {redeemableValue(outcome, pos) > 0n && (
                <a
                  href={`/market/${id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-11 items-center justify-center text-sm font-semibold text-[var(--accent-ink)] underline"
                >
                  Collect on Polaris
                </a>
              )}
            </>
          ) : (
            <p className="text-sm text-[var(--muted)]">
              {outcome ? 'Trading is closed.' : 'Trading has closed. Waiting for the result.'}
            </p>
          )}

          {holds && <PositionLine yes={pos.yes} no={pos.no} />}
          <TradeStatus result={trade.result} />
        </CardBody>
      </Card>
    </main>
  );
}
