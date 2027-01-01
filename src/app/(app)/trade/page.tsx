'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { MarketScreen, MarketSkeleton } from '@/components/market-screen';
import { PastRounds } from '@/components/past-rounds';
import { ErrorState } from '@/components/ui/feedback';
import { api } from '@/lib/api';
import { closingTime, showUsd, sideText } from '@/lib/market-line';
import { isTradable, rankMarkets } from '@/lib/rank-markets';
import { useNow } from '@/lib/use-now';
import { useSpotPrice } from '@/lib/use-spot-price';
import { messageFromApiError } from '@/lib/user-messages';

/** The whole product on one screen: the market that closes soonest, any others, and how past ones ended. */
export default function HomePage() {
  const { data: markets, error, isFetching, refetch } = useQuery({
    queryKey: ['markets'],
    queryFn: api.listMarkets,
    refetchInterval: 30_000,
  });
  const now = useNow();
  const spot = useSpotPrice(now);
  const open = markets ? rankMarkets(markets, now) : [];

  // Kept for as long as this screen is: the market must not change under
  // someone filling in a forecast, and whoever watched it close should see how it ended.
  const [shownId, setShownId] = useState<string | null>(null);
  if (shownId === null && open.length > 0) setShownId(open[0].contractId);

  if (!markets) {
    if (!error) return <MarketSkeleton />;
    return (
      <ErrorState
        title="Couldn't load the market"
        detail={messageFromApiError(error)}
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    );
  }

  const others = open.filter((m) => m.contractId !== shownId);
  const past = markets
    .filter((m) => !isTradable(m, now) && m.contractId !== shownId)
    .sort((a, b) => b.expiry - a.expiry);

  return (
    <>
      {shownId ? (
        <MarketScreen id={shownId} />
      ) : (
        <div>
          <h1 className="text-balance text-3xl font-bold tracking-tight sm:text-4xl">No question open right now</h1>
          <p className="mt-2 text-lg text-[var(--muted)]">
            {spot && `XLM is $${showUsd(spot)} now. `}The next question appears here as soon as it opens.
          </p>
        </div>
      )}
      {others.length > 0 && (
        <section aria-labelledby="others" className="mt-10">
          <h2 id="others" className="text-lg font-semibold">
            Also open
          </h2>
          <ul className="mt-2 divide-y divide-[var(--line)] border-y border-[var(--line)]">
            {others.map((m) => (
              <li key={m.contractId}>
                <Link href={`/market/${m.contractId}`} className="flex min-h-14 items-center font-semibold hover:underline">
                  Will XLM be {sideText(m.strikePriceCents, 'Yes')} at {closingTime(m.expiry, now)}?
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <PastRounds rounds={past} now={now} />
    </>
  );
}
