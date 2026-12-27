'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { messageFromApiError } from '@/lib/user-messages';
import { Card, CardBody } from '@/components/ui/card';
import { ErrorState, Loading, Skeleton } from '@/components/ui/feedback';
import { NoOpenMarkets } from '@/components/no-open-markets';
import { OddsBar } from '@/components/odds-bar';
import { TradeCard, TradeFormSkeleton } from '@/components/trade-card';
import { centsToUsd, formatCountdown } from '@/lib/format';
import { rankMarkets } from '@/lib/rank-markets';
import { useNow } from '@/lib/use-now';

/**
 * The app's home: one open market, featured full-width, tradeable without
 * leaving this page — not a grid of everything. Ranked by `rankMarkets`
 * (soonest-to-expire first for now; see that file's doc comment for why).
 * The full list lives at `/markets`.
 */
export default function TradePage() {
  const { data: markets, error, isFetching, refetch } = useQuery({
    queryKey: ['markets'],
    queryFn: api.listMarkets,
    refetchInterval: 30_000,
  });
  const [featuredId, setFeaturedId] = useState<string | null>(null);
  const now = useNow();

  const ranked = markets ? rankMarkets(markets, now) : [];
  // By id, not position: the list reorders as markets open and close, and the
  // market must not change under someone filling in a trade.
  const featuredIndex = Math.max(0, ranked.findIndex((m) => m.contractId === featuredId));
  const featured = ranked[featuredIndex];

  const { data: price } = useQuery({
    queryKey: ['price', featured?.contractId],
    queryFn: () => api.getPrice(featured!.contractId),
    enabled: !!featured,
    refetchInterval: 15_000,
  });

  if (!markets) {
    if (error) {
      return (
        <ErrorState
          title="Couldn't load markets"
          detail={messageFromApiError(error)}
          onRetry={() => void refetch()}
          retrying={isFetching}
        />
      );
    }
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Loading label="Loading markets" className="space-y-4 lg:col-span-2">
          <Skeleton className="h-9 w-3/4" />
          <Skeleton className="h-20" />
        </Loading>
        <Card>
          <CardBody>
            <TradeFormSkeleton />
          </CardBody>
        </Card>
      </div>
    );
  }
  if (!featured) return <NoOpenMarkets headingLevel="h1" />;

  return (
    <div>
      <div className="mb-4 flex min-h-11 items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">XLM/USD</span>
        {ranked.length > 1 && (
          <button
            type="button"
            onClick={() => setFeaturedId(ranked[(featuredIndex + 1) % ranked.length].contractId)}
            className="min-h-11 text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)]"
          >
            Next market ({ranked.length - 1} more) →
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <h1 className="mb-4 text-2xl font-bold text-balance sm:text-3xl">
            Will XLM be at or above {centsToUsd(featured.strikePriceCents)} when this closes?
          </h1>
          {price && (
            <Card className="mb-4">
              <CardBody>
                <OddsBar yesBps={price.yesBps} noBps={price.noBps} />
              </CardBody>
            </Card>
          )}
          <p className="text-sm text-[var(--muted)]">Closes in {formatCountdown(featured.expiry, now)}</p>
        </div>

        {/* Keyed: a half-typed amount or a result belongs to one market. */}
        <TradeCard key={featured.contractId} marketId={featured.contractId} />
      </div>

      <div className="mt-10 border-t border-[var(--line)] pt-4 text-center">
        <Link
          href="/markets"
          className="inline-flex min-h-11 items-center text-sm text-[var(--muted)] hover:text-[var(--ink)] hover:underline"
        >
          Browse all markets →
        </Link>
      </div>
    </div>
  );
}
