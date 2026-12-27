'use client';

import { useQuery } from '@tanstack/react-query';
import { api, errorStatus } from '@/lib/api';
import { useWallet } from '@/lib/wallet-provider';
import { Card, CardBody } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ErrorState, Loading, Skeleton } from '@/components/ui/feedback';
import { ResultReveal } from '@/components/result-reveal';
import { TradeForm, TradeStatus } from '@/components/trade-form';
import { stroopsToXlm, isPollableStatus, RESOLUTION_POLL_MS } from '@/lib/format';
import { redeemableValue, type MarketStatus } from '@/lib/portfolio';
import { isTradable } from '@/lib/rank-markets';
import { useNextRound } from '@/lib/use-next-round';
import { useNow } from '@/lib/use-now';
import { useTrade } from '@/lib/use-trade';

const OUTCOME_TEXT = {
  ResolvedYes: 'This market has closed. The result was YES.',
  ResolvedNo: 'This market has closed. The result was NO.',
  Cancelled: 'This market was cancelled.',
} as const;

/**
 * A classic market's trade card: trade while it's open, see the result and
 * collect once it isn't. Used by the market page and the featured market on
 * `/trade`; the trading itself is `TradeForm`.
 *
 * Fully self-contained: fetches its own data by `marketId`, so it's a true
 * drop-in regardless of what else a given page already fetched (React Query
 * dedupes identical query keys, so this costs nothing extra).
 */
export function TradeCard({
  marketId,
  className,
  rolloverFromMarketId,
}: {
  marketId: string;
  className?: string;
  /**
   * Set when this market was reached via a resolved predecessor's "Next
   * round is live" link (see `ResultReveal`/`useNextRound`). If the wallet
   * holds a redeemable win there, the amount field prefills with it and
   * buying redeems the old position first — two sequential calls to the
   * existing `redeem`/`buy` paths. If the redeem succeeds but the buy then
   * fails, the user simply holds the redeemed XLM, and is told so.
   */
  rolloverFromMarketId?: string;
}) {
  const { wallet } = useWallet();
  const trade = useTrade('market');
  const now = useNow();

  const marketQuery = useQuery({
    queryKey: ['market', marketId],
    queryFn: () => api.getMarket(marketId),
    // Keeps polling while a resolution could still land, so a bettor sitting
    // on this card sees it happen instead of only on next page load — see
    // result-reveal.tsx for the moment this feeds.
    refetchInterval: (query) => (isPollableStatus(query.state.data?.status) ? RESOLUTION_POLL_MS : false),
  });
  const market = marketQuery.data;
  const stateQuery = useQuery({
    queryKey: ['state', marketId],
    queryFn: () => api.getMarketState(marketId),
    refetchInterval: isPollableStatus(market?.status) ? RESOLUTION_POLL_MS : false,
  });
  const state = stateQuery.data;
  const open = !!market && isTradable(market, now);
  const feeQuery = useQuery({
    queryKey: ['fee', marketId],
    queryFn: () => api.getFee(marketId),
    enabled: open,
    refetchInterval: 15_000,
  });
  const { data: position } = useQuery({
    queryKey: ['position', marketId, wallet?.address],
    queryFn: () => api.getPosition(marketId, wallet!.address),
    enabled: !!wallet,
    refetchInterval: open ? 30_000 : false,
  });
  const nextRound = useNextRound(market);

  const { data: rolloverState } = useQuery({
    queryKey: ['state', rolloverFromMarketId],
    queryFn: () => api.getMarketState(rolloverFromMarketId!),
    enabled: !!rolloverFromMarketId,
  });
  const { data: rolloverPosition } = useQuery({
    queryKey: ['position', rolloverFromMarketId, wallet?.address],
    queryFn: () => api.getPosition(rolloverFromMarketId!, wallet!.address),
    enabled: !!rolloverFromMarketId && !!wallet,
  });
  const rolloverPayout =
    rolloverState && rolloverPosition
      ? redeemableValue(rolloverState.status, { yes: BigInt(rolloverPosition.yes), no: BigInt(rolloverPosition.no) })
      : 0n;

  const failed = [marketQuery, stateQuery, feeQuery].filter((q) => q.isError && !q.data);
  if (failed.length > 0) {
    // The page around this already explains a market that doesn't exist.
    if (errorStatus(marketQuery.error) === 404) return null;
    return (
      <ErrorState
        title="Couldn't load trading"
        onRetry={() => failed.forEach((q) => void q.refetch())}
        retrying={failed.some((q) => q.isFetching)}
      />
    );
  }

  const pos = position ? { yes: BigInt(position.yes), no: BigInt(position.no) } : null;
  const holds = !!pos && (pos.yes > 0n || pos.no > 0n);
  const outcome: Exclude<MarketStatus, 'Open'> | null = state && state.status !== 'Open' ? state.status : null;
  const payout = outcome && pos ? redeemableValue(outcome, pos) : 0n;

  let body: React.ReactNode;
  if (!market || !state || (open && !feeQuery.data)) {
    body = <TradeFormSkeleton />;
  } else if (open && !outcome) {
    body = (
      <TradeForm
        kind="market"
        contractId={marketId}
        poolYes={BigInt(state.poolYes)}
        poolNo={BigInt(state.poolNo)}
        feeBps={feeQuery.data!.feeBps}
        position={pos}
        trade={trade}
        collectFirst={
          rolloverFromMarketId && rolloverPayout > 0n
            ? { call: { contractId: rolloverFromMarketId, fn: 'redeem', args: {} }, payout: rolloverPayout }
            : undefined
        }
      />
    );
  } else {
    const nextRoundHref = nextRound ? `/market/${nextRound.contractId}?rolloverFrom=${marketId}` : undefined;
    body = (
      <div className="space-y-3">
        {outcome && holds ? (
          <ResultReveal status={outcome} position={pos} nextRoundHref={nextRoundHref} />
        ) : (
          <p className="text-sm text-[var(--muted)]">
            {outcome ? OUTCOME_TEXT[outcome] : 'Trading has closed. Waiting for the result, which usually takes a few minutes.'}
          </p>
        )}
        {payout > 0n && (
          <Button
            className="w-full"
            disabled={trade.phase !== null}
            onClick={() =>
              void trade.run(
                wallet!,
                { contractId: marketId, fn: 'redeem', args: {} },
                `Collected. ${stroopsToXlm(payout)} XLM is back in your balance.`,
              )
            }
          >
            {trade.phase ? 'Collecting…' : `Collect ${stroopsToXlm(payout)} XLM`}
          </Button>
        )}
      </div>
    );
  }

  return (
    <Card className={className}>
      <CardBody>
        {body}
        {holds && <PositionLine yes={pos.yes} no={pos.no} />}
        <TradeStatus result={trade.result} />
      </CardBody>
    </Card>
  );
}

export function PositionLine({ yes, no }: { yes: bigint; no: bigint }) {
  return (
    <p className="mt-4 border-t border-[var(--line)] pt-3 text-sm text-[var(--muted)]">
      Your position:{' '}
      <span className="font-semibold text-[var(--ink)]">
        {[yes > 0n && `${stroopsToXlm(yes)} YES`, no > 0n && `${stroopsToXlm(no)} NO`].filter(Boolean).join(' / ')}
      </span>
    </p>
  );
}

export function TradeFormSkeleton() {
  return (
    <Loading label="Loading trading" className="space-y-3">
      <Skeleton className="h-11" />
      <Skeleton className="h-16" />
      <Skeleton className="h-10" />
      <Skeleton className="h-11" />
    </Loading>
  );
}
