'use client';

import { useQuery } from '@tanstack/react-query';
import { api, errorStatus, type WatchedMarket } from '@/lib/api';
import { messageFromApiError } from '@/lib/user-messages';
import { EmbedCodeButton } from '@/components/embed-code-button';
import { TradeCard } from '@/components/trade-card';
import { ErrorState, Loading, Skeleton } from '@/components/ui/feedback';
import { centsToUsd, formatCountdown, isPollableStatus, RESOLUTION_POLL_MS } from '@/lib/format';
import { closingTime, sideText, winningLine } from '@/lib/market-line';
import type { Side } from '@/lib/quote';
import { isTradable } from '@/lib/rank-markets';
import { useNow } from '@/lib/use-now';

/** One market from question to result. The home screen and a market's own link both show exactly this. */
export function MarketScreen({ id, rolloverFrom, side }: { id: string; rolloverFrom?: string; side?: Side }) {
  const now = useNow();
  const { data: market, error, isFetching, refetch } = useQuery({
    queryKey: ['market', id],
    queryFn: () => api.getMarket(id),
    refetchInterval: (query) => (isPollableStatus(query.state.data?.status) ? RESOLUTION_POLL_MS : false),
  });

  if (!market) {
    if (!error) return <MarketSkeleton />;
    // 400 is the backend refusing something that isn't a contract id at all.
    const missing = [400, 404].includes(errorStatus(error) ?? 0);
    return (
      <ErrorState
        title={missing ? "We couldn't find that market" : "Couldn't load this market"}
        detail={missing ? 'Check the link, or go to the home screen for the open one.' : messageFromApiError(error)}
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    );
  }

  const open = isTradable(market, now);
  const line = sideText(market.strikePriceCents, 'Yes');
  const closes = closingTime(market.expiry, now);
  return (
    <div>
      <h1 className="text-balance text-3xl font-bold tracking-tight sm:text-4xl">
        {open ? `Will XLM be ${line} at ${closes}?` : `Was XLM ${line} at ${closes}?`}
      </h1>
      <p className="mb-4 mt-2 text-[var(--muted)]">{open ? `Closes in ${formatCountdown(market.expiry, now)}` : 'Closed'}</p>
      <TradeCard key={id} marketId={id} rolloverFromMarketId={rolloverFrom} initialSide={side} />
      <Details market={market} open={open} />
    </div>
  );
}

function Details({ market, open }: { market: WatchedMarket; open: boolean }) {
  const { data: fee } = useQuery({
    queryKey: ['fee', market.contractId],
    queryFn: () => api.getFee(market.contractId),
    enabled: open,
    refetchInterval: 15_000,
  });
  return (
    <details className="mt-3">
      <summary className="inline-flex min-h-11 cursor-pointer items-center text-[var(--muted)] underline hover:text-[var(--ink)]">
        How the result is decided
      </summary>
      <div className="space-y-3 pb-2 leading-relaxed">
        <p>
          We take the last XLM price published by the close on Reflector, a public price feed, and round it to the nearest cent.{' '}
          {winningLine(market.strikePriceCents)} rounds up to {centsToUsd(market.strikePriceCents)}, so it counts as above.
        </p>
        <p>
          If no price arrives within {formatCountdown(market.gracePeriodSecs, 0)} of the close, the market is cancelled and each
          XLM of possible payout returns 0.50 XLM.
        </p>
        {fee && <p>The fee is {(fee.feeBps / 100).toFixed(2)}% and is already in the numbers you see.</p>}
        <EmbedCodeButton contractId={market.contractId} />
      </div>
    </details>
  );
}

export function MarketSkeleton() {
  return (
    <Loading label="Loading market" className="space-y-4">
      <Skeleton className="h-20 w-4/5" />
      <Skeleton className="h-96 rounded-2xl" />
    </Loading>
  );
}
