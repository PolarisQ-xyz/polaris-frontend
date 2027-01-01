'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { api, errorStatus } from '@/lib/api';
import { useWallet } from '@/lib/wallet-provider';
import { Card, CardBody } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { PriceLine } from '@/components/price-line';
import { ErrorState, Loading, Skeleton } from '@/components/ui/feedback';
import { ResultReveal } from '@/components/result-reveal';
import { ForecastReview, useForecast } from '@/components/track-record';
import { TradeForm, TradeStatus } from '@/components/trade-form';
import { centsToUsd, stroopsToXlm, isPollableStatus, RESOLUTION_POLL_MS } from '@/lib/format';
import { closingTime, sideText, winningLine } from '@/lib/market-line';
import { redeemableValue, type MarketStatus, type Position } from '@/lib/portfolio';
import type { Side } from '@/lib/quote';
import { isTradable } from '@/lib/rank-markets';
import { useNextRound } from '@/lib/use-next-round';
import { useNow } from '@/lib/use-now';
import { useSpotPrice } from '@/lib/use-spot-price';
import { useTrade } from '@/lib/use-trade';

/**
 * A classic market's trade card: trade while it's open, see the result and
 * collect once it isn't. Once someone holds something, what they hold comes
 * first and the form is a tap away; the trading itself is `TradeForm`.
 *
 * Fully self-contained: fetches its own data by `marketId`, so it's a true
 * drop-in regardless of what else a given page already fetched (React Query
 * dedupes identical query keys, so this costs nothing extra).
 */
export function TradeCard({
  marketId,
  rolloverFromMarketId,
  initialSide,
}: {
  marketId: string;
  initialSide?: Side;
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
  const spot = useSpotPrice(now);
  const forecast = useForecast(wallet?.address, marketId);
  const [form, setForm] = useState<'buy' | 'sell' | null>(null);
  /** Opening or leaving the form replaces what had focus, so focus moves to what replaced it. */
  const content = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false);
  const show = (next: 'buy' | 'sell' | null) => {
    moveFocus.current = true;
    setForm(next);
  };
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    content.current?.focus();
  }, [form]);

  const marketQuery = useQuery({
    queryKey: ['market', marketId],
    queryFn: () => api.getMarket(marketId),
    // Keeps polling while a resolution could still land, so someone sitting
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
  const { data: position, isLoading: positionLoading } = useQuery({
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

  const trading = open && !outcome;
  let body: React.ReactNode;
  if (!market || !state || (open && !feeQuery.data) || (trading && positionLoading && !form)) {
    // A closed market has no form coming, only a result.
    body = market && !open ? <p className="text-lg">Getting the result…</p> : <TradeFormSkeleton />;
  } else if (trading && holds && !form && !trade.phase) {
    body = (
      <div className="space-y-4">
        <Holding position={pos} strikePriceCents={market.strikePriceCents} when={`at ${closingTime(market.expiry, now)}`} />
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={() => show('sell')}>
            Sell
          </Button>
          <Button variant="outline" onClick={() => show('buy')}>
            Add to it
          </Button>
        </div>
      </div>
    );
  } else if (trading) {
    body = (
      <TradeForm
        key={form === 'sell' ? 'sell' : 'buy'}
        market={market}
        // Adding to a forecast means the side already held.
        initialSide={holds && !(pos.yes > 0n && pos.no > 0n) ? (pos.yes > 0n ? 'Yes' : 'No') : initialSide}
        initialMode={form ?? 'buy'}
        onTouched={() => setForm((f) => f ?? 'buy')}
        onDone={() => show(null)}
        onCancel={holds ? () => show(null) : undefined}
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
    body = (
      <div className="space-y-4">
        {outcome && outcome !== 'Cancelled' && (
          <PriceLine closed strikePriceCents={market.strikePriceCents} usd={centsToUsd(state.finalPrice).slice(1)} />
        )}
        {outcome && holds && <ResultReveal status={outcome} position={pos} />}
        <p className="text-lg leading-snug">
          {outcome
            ? outcomeText(outcome, market.strikePriceCents, state.finalPrice)
            : 'Closed. Waiting for the result, which usually takes a few minutes.'}
        </p>
        {outcome && forecast && <ForecastReview forecast={forecast} status={outcome} strikePriceCents={market.strikePriceCents} />}
        {!outcome && holds && <Holding position={pos} strikePriceCents={market.strikePriceCents} when="at the close" />}
        {payout > 0n && (
          <Button
            size="lg"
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
        {nextRound && (
          <Link
            href={`/market/${nextRound.contractId}?rolloverFrom=${marketId}`}
            className={buttonVariants({ variant: payout > 0n ? 'outline' : 'primary', className: 'w-full' })}
          >
            Next round is open
          </Link>
        )}
        {outcome && !nextRound && (
          <Link href="/trade" className={buttonVariants({ variant: 'outline', className: 'w-full' })}>
            See the current question
          </Link>
        )}
      </div>
    );
  }

  const done = trade.result?.tone === 'success';
  return (
    <Card>
      <CardBody>
        {trading && market && spot && <PriceLine strikePriceCents={market.strikePriceCents} usd={spot} />}
        <TradeStatus result={done ? trade.result : null} className="mb-4" />
        <div ref={content} tabIndex={-1} className="outline-none">
          {body}
        </div>
        <TradeStatus result={done ? null : trade.result} className="mt-4" />
      </CardBody>
    </Card>
  );
}

/** What someone holds, as the sentence it stands for. */
export function Holding({ position, strikePriceCents, when }: { position: Position; strikePriceCents: string; when: string }) {
  const sides = (['Yes', 'No'] as const).filter((s) => position[s === 'Yes' ? 'yes' : 'no'] > 0n);
  return (
    <div>
      <p className="text-sm font-medium text-[var(--muted)]">Your forecast</p>
      {sides.map((s) => (
        <p key={s} className="mt-1 text-pretty text-xl leading-snug">
          If XLM is {sideText(strikePriceCents, s)} {when}, you get{' '}
          <b className="whitespace-nowrap">{stroopsToXlm(position[s === 'Yes' ? 'yes' : 'no'])} XLM</b>.
        </p>
      ))}
      {sides.length === 1 && <p className="mt-1 text-[var(--muted)]">If not, you get nothing.</p>}
    </div>
  );
}

function outcomeText(outcome: Exclude<MarketStatus, 'Open'>, strikePriceCents: string, finalPrice: string): string {
  if (outcome === 'Cancelled') return 'This market was cancelled, so each XLM of possible payout returns 0.50 XLM.';
  const where = outcome === 'ResolvedYes' ? 'above' : 'below';
  return `XLM closed at ${centsToUsd(finalPrice)}, rounded to the cent. That is ${where} the ${winningLine(strikePriceCents)} line.`;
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
