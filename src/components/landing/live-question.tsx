'use client';

import Link from 'next/link';
import { PriceLine } from '@/components/price-line';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardBody } from '@/components/ui/card';
import { MarketSkeleton } from '@/components/market-screen';
import { ErrorState } from '@/components/ui/feedback';
import { formatCountdown } from '@/lib/format';
import { closingTime, sideText } from '@/lib/market-line';
import { useNow } from '@/lib/use-now';
import { useSpotPrice } from '@/lib/use-spot-price';
import { useFeaturedMarket } from './use-featured-market';

const CHOICE =
  'flex min-h-20 items-center justify-center rounded-xl border border-[var(--line)] px-3 text-center text-lg font-semibold transition-colors hover:border-[var(--accent-ink)] hover:bg-[var(--accent-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]';

/**
 * Today's real question. Answering it opens the app with that side chosen:
 * betting itself stays in the app, which refuses to run inside other sites.
 */
export function LiveQuestion() {
  const { data: market, isPending, isError, isFetching, refetch } = useFeaturedMarket();
  const now = useNow();
  const spot = useSpotPrice(now);

  if (isPending) return <MarketSkeleton />;
  if (isError && !market) {
    return (
      <ErrorState
        title="Couldn't load today's question"
        detail="The market service isn't answering. Your connection may be down, or ours."
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    );
  }
  if (!market) {
    return (
      <Card>
        <CardBody className="space-y-4 sm:p-7">
          {spot && <p className="text-3xl font-bold tracking-tight tabular-nums">XLM is ${spot} now</p>}
          <p className="text-lg text-[var(--muted)]">The next question isn&rsquo;t open yet. Past results are in the app.</p>
          <Link href="/trade" className={buttonVariants({ size: 'lg', className: 'w-full' })}>
            See past results
          </Link>
        </CardBody>
      </Card>
    );
  }
  return (
    <Card>
      <CardBody className="sm:p-7">
        <h2 className="text-balance text-2xl font-bold tracking-tight">
          Will XLM be {sideText(market.strikePriceCents, 'Yes')} at {closingTime(market.expiry, now)}?
        </h2>
        <p className="mb-5 mt-1 text-[var(--muted)]">Closes in {formatCountdown(market.expiry, now)}</p>
        {spot && <PriceLine strikePriceCents={market.strikePriceCents} usd={spot} />}
        <div className="grid grid-cols-2 gap-2">
          {(['No', 'Yes'] as const).map((side) => (
            <Link key={side} href={`/market/${market.contractId}?side=${side}`} className={CHOICE}>
              <span className="first-letter:uppercase">{sideText(market.strikePriceCents, side)}</span>
            </Link>
          ))}
        </div>
      </CardBody>
    </Card>
  );
}
