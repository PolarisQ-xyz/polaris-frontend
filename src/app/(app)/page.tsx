'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { api, type WatchedMarket } from '@/lib/api';
import { Card, CardBody } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { OddsBar } from '@/components/odds-bar';
import { TradeCard } from '@/components/trade-card';
import { centsToUsd, statusLabel } from '@/lib/format';
import { rankMarkets } from '@/lib/rank-markets';
import { nextFeaturedId, otherRankedCount, resolveFeaturedMarket } from '@/lib/featured-market';
import { qk } from '@/lib/query-keys';
import { useCountdown } from '@/lib/use-countdown';

/**
 * The primary landing experience: one open market, featured full-width,
 * tradeable without leaving this page — not a grid of everything. Ranked by
 * `rankMarkets` (soonest-to-expire first for now; see that file's doc
 * comment for why). The full grid still exists at `/markets`, linked from
 * here, not deleted.
 */
export default function HomePage() {
  const {
    data: markets,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['markets'],
    queryFn: api.listMarkets,
    refetchInterval: 30_000,
  });
  // #102: track the featured market by contractId, not by index into a list
  // that is re-ranked on every refetch.
  const [featuredId, setFeaturedId] = useState<string | null>(null);
  const [lastFeatured, setLastFeatured] = useState<WatchedMarket | null>(null);

  const ranked = markets ? rankMarkets(markets) : [];
  const featured = resolveFeaturedMarket(ranked, markets ?? [], featuredId, lastFeatured);
  const otherCount = otherRankedCount(ranked, featured?.contractId ?? null);

  // Pin the first market shown (so a later refetch can't swap it) and keep
  // its latest row for when it drops out of `ranked`. Adjusting state during
  // render, guarded so it settles after one pass:
  // https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes
  if (featured && featuredId === null) setFeaturedId(featured.contractId);
  if (featured && featured !== lastFeatured) setLastFeatured(featured);
  const countdown = useCountdown(featured?.status === 'watching' ? featured.expiry : undefined);

  const { data: price } = useQuery({
    queryKey: qk.market.price(featured?.contractId),
    queryFn: () => api.getPrice(featured!.contractId),
    enabled: !!featured,
    refetchInterval: 15_000,
  });

  const { data: ticker } = useQuery({
    queryKey: qk.ticker(),
    queryFn: api.getXlmUsdPrice,
    enabled: !!featured,
    refetchInterval: 15_000,
  });

  if (isLoading) {
    return <p className="text-sm text-[var(--muted)]">Loading markets…</p>;
  }
  if (error) {
    return (
      <p className="text-sm text-[var(--no)]">Couldn&rsquo;t reach the backend: {(error as Error).message}</p>
    );
  }
  if (!featured) {
    return (
      <div>
        <h1 className="mb-2 text-2xl font-bold">No open markets right now</h1>
        <p className="mb-4 text-sm text-[var(--muted)]">
          Nothing&rsquo;s currently taking bets. Check what&rsquo;s already settled, or create a new one.
        </p>
        <Link href="/markets" className="text-sm font-semibold text-[var(--accent-ink)] hover:underline">
          See all markets →
        </Link>
      </div>
    );
  }

  const strikeUsd = featured.strikePriceCents / 100;
  const distancePct =
    ticker && strikeUsd > 0 ? ((ticker.priceCents / 100 - strikeUsd) / strikeUsd) * 100 : null;

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--faint)]">XLM/USD</span>
        {otherCount > 0 && (
          <button
            type="button"
            onClick={() => setFeaturedId(nextFeaturedId(ranked, featured.contractId))}
            className="text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)]"
          >
            Next market ({otherCount} more) →
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="mb-3">
            <Badge>{statusLabel(featured.status)}</Badge>
          </div>
          <h1 className="mb-4 text-3xl font-bold text-balance">
            Will XLM be ≥ {centsToUsd(featured.strikePriceCents)} by expiry?
          </h1>

          <p className="mb-4 text-sm text-[var(--muted)]">
            {ticker ? (
              <>
                XLM now: ${(ticker.priceCents / 100).toFixed(4)}
                {distancePct !== null && (
                  <span className={distancePct >= 0 ? 'text-[var(--yes)]' : 'text-[var(--no)]'}>
                    {' '}
                    ({distancePct >= 0 ? '▲' : '▼'} {Math.abs(distancePct).toFixed(1)}%{' '}
                    {distancePct >= 0 ? 'above' : 'below'} strike)
                  </span>
                )}
              </>
            ) : (
              <>XLM now: —</>
            )}
          </p>

          {price && (
            <Card className="mb-4">
              <CardBody>
                <OddsBar yesBps={price.yesBps} noBps={price.noBps} />
              </CardBody>
            </Card>
          )}

          {/* #261: a countdown only while open; otherwise the market's status. */}
          <p className="text-sm text-[var(--muted)]">
            {featured.status === 'watching' && countdown ? `closes in ${countdown}` : statusLabel(featured.status)}
          </p>
        </div>

        <div>
          <TradeCard marketId={featured.contractId} />
        </div>
      </div>

      <div className="mt-10 border-t border-[var(--line)] pt-4 text-center">
        <Link href="/markets" className="text-sm text-[var(--muted)] hover:text-[var(--ink)] hover:underline">
          Browse all markets →
        </Link>
      </div>
    </div>
  );
}
