'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { MarketSkeleton } from '@/components/market-screen';
import { PriceLine } from '@/components/price-line';
import { Turns } from '@/components/trade-form';
import { buttonVariants } from '@/components/ui/button-variants';
import { ErrorState } from '@/components/ui/feedback';
import { api } from '@/lib/api';
import { formatCountdown } from '@/lib/format';
import { closingTime, showUsd, sideText } from '@/lib/market-line';
import { quoteTrade } from '@/lib/quote';
import { useNow } from '@/lib/use-now';
import { useSpotPrice } from '@/lib/use-spot-price';
import { useFeaturedMarket } from './use-featured-market';

const STAKE = '10';
const HEADLINE = 'text-balance text-2xl font-bold leading-tight tracking-tight sm:text-3xl';
const PANEL = 'rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-7';
const CHOICE =
  'flex min-h-24 flex-col items-center justify-center rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-3 py-4 text-center transition-colors hover:border-[var(--accent-ink)] hover:bg-[var(--accent-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]';

/**
 * The question that is open right now, as the page itself. Answering it opens
 * the app with that side chosen: forecasting stays in the app, which refuses to
 * run inside other sites.
 */
export function LiveQuestion() {
  const { data: market, isPending, isError, isFetching, refetch } = useFeaturedMarket();
  const now = useNow();
  const spot = useSpotPrice(now);
  // Both optional: without them the sides are still there to pick.
  const { data: state } = useQuery({
    queryKey: ['state', market?.contractId],
    queryFn: () => api.getMarketState(market!.contractId),
    enabled: !!market,
  });
  const { data: fee } = useQuery({
    queryKey: ['fee', market?.contractId],
    queryFn: () => api.getFee(market!.contractId),
    enabled: !!market,
  });

  if (isPending) return <MarketSkeleton />;
  if (!market) {
    return (
      <div className={`${PANEL} space-y-5`}>
        <h2 className={HEADLINE}>{spot ? `XLM is $${showUsd(spot)} now` : 'Forecast the price of XLM'}</h2>
        {isError ? (
          <ErrorState
            title="Couldn't load the current question"
            detail="The market service isn't answering. Your connection may be down, or ours."
            onRetry={() => void refetch()}
            retrying={isFetching}
          />
        ) : (
          <>
            <p className="text-lg text-[var(--muted)]">No question is open yet. You can see how past ones ended.</p>
            <Link href="/trade" className={buttonVariants({ size: 'lg' })}>
              See past results
            </Link>
          </>
        )}
      </div>
    );
  }

  const quoteFor = (side: 'Yes' | 'No') =>
    state && fee
      ? quoteTrade({
          mode: 'buy',
          side,
          amount: STAKE,
          poolYes: BigInt(state.poolYes),
          poolNo: BigInt(state.poolNo),
          feeBps: fee.feeBps,
          balance: null,
          held: 0n,
        })
      : null;

  return (
    <div className={PANEL}>
      <h2 className={HEADLINE}>
        Will XLM be {sideText(market.strikePriceCents, 'Yes')} at {closingTime(market.expiry, now)}?
      </h2>
      <p className="mb-6 mt-2 text-pretty text-[var(--muted)]">
        XLM is a digital coin. Closes in {formatCountdown(market.expiry, now)}.
      </p>
      {spot && <PriceLine strikePriceCents={market.strikePriceCents} usd={spot} />}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.25rem),1fr))] gap-3">
        {(['No', 'Yes'] as const).map((side) => {
          const quote = quoteFor(side);
          return (
            <Link key={side} href={`/market/${market.contractId}?side=${side}`} className={CHOICE}>
              <span className="text-xl font-bold first-letter:uppercase sm:text-2xl">{sideText(market.strikePriceCents, side)}</span>
              {quote?.ok && (
                <span className="mt-1 tabular-nums text-[var(--muted)]">
                  <Turns from={quote.amount} to={quote.receive} /> XLM
                </span>
              )}
            </Link>
          );
        })}
      </div>
      <p className="mt-4 text-balance text-center text-[var(--muted)]">Right, and you collect. Wrong, and you lose the {STAKE}.</p>
    </div>
  );
}
