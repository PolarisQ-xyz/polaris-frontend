'use client';

import Link from 'next/link';
import { OddsBar } from '@/components/odds-bar';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardBody } from '@/components/ui/card';
import { cn } from '@/lib/cn';
import { centsToUsd, formatCountdown } from '@/lib/format';
import { useFeaturedMarket } from './use-featured-market';

/** The open market with its real odds, or a card clearly labelled as an example. */
export function HeroMarketCard() {
  const { data: market } = useFeaturedMarket();

  return (
    <Card className="mx-auto max-w-sm shadow-xl">
      <CardBody className="space-y-4">
        <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide">
          <span className="text-[var(--faint)]">XLM/USD</span>
          {market ? (
            <span className="flex items-center gap-1.5 text-[var(--yes)]">
              <span aria-hidden className="h-2 w-2 rounded-full bg-[var(--yes)]" />
              Open now
            </span>
          ) : (
            <span className="rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[var(--ink-soft)]">
              Example
            </span>
          )}
        </div>

        <h2 className="text-lg font-semibold leading-snug">
          {market
            ? `Will XLM be at or above ${centsToUsd(market.strikePriceCents)} when this market closes?`
            : 'Will XLM be at or above $0.11 this time tomorrow?'}
        </h2>

        {market ? (
          market.odds && <OddsBar yesBps={market.odds.yesBps} noBps={market.odds.noBps} />
        ) : (
          <OddsBar yesBps={5600} noBps={4400} />
        )}

        <Link
          href={market ? `/market/${market.contractId}` : '/trade?new=1'}
          className={cn(buttonVariants({ variant: 'outline', size: 'md' }), 'w-full')}
        >
          {market ? 'Trade this market' : 'Go to the app'}
        </Link>

        <p className="text-center text-xs text-[var(--faint)]">
          {market
            ? `Live odds. Closes in ${formatCountdown(market.expiry)}.`
            : 'Not a real market. The odds are made up.'}
        </p>
      </CardBody>
    </Card>
  );
}
