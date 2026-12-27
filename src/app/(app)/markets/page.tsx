'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { api, type WatchedMarket } from '@/lib/api';
import { messageFromApiError } from '@/lib/user-messages';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ErrorState, Loading, Skeleton } from '@/components/ui/feedback';
import { NoOpenMarkets } from '@/components/no-open-markets';
import { centsToUsd, formatCountdown, formatDateTime, statusLabel } from '@/lib/format';
import { isTradable, rankMarkets } from '@/lib/rank-markets';
import { useNow } from '@/lib/use-now';

/** Closed markets shown per "Show more". */
const PAGE_SIZE = 20;

const ROW = 'flex min-h-14 items-center gap-3 px-4 py-3 transition-colors hover:bg-[var(--surface-2)] sm:gap-5 sm:px-5';

function statusTone(status: string): 'yes' | 'no' | 'warn' | 'neutral' {
  if (status === 'settled') return 'yes';
  if (status === 'cancelled') return 'no';
  if (status === 'pending' || status === 'settling' || status === 'cancelling') return 'warn';
  return 'neutral';
}

/**
 * `null` (never `0`) means "no history to compare against yet" — a market
 * younger than the backend's snapshot window, or the snapshot service
 * hasn't run long enough since a fresh deploy. Rendered as a plain dash,
 * not a fabricated "+0%", so it reads as "not enough data" rather than
 * "hasn't moved" — see `polaris-oracle`'s `GET /markets/:id/price` doc
 * comment for why that distinction is made server-side too.
 */
function ChangeCell({ yesBpsChange }: { yesBpsChange: number | null | undefined }) {
  if (yesBpsChange === null || yesBpsChange === undefined) {
    return <span className="text-[var(--muted)]">—</span>;
  }
  const pct = Math.round(yesBpsChange / 100);
  const color = pct > 0 ? 'var(--yes)' : pct < 0 ? 'var(--no)' : 'var(--muted)';
  return (
    <span style={{ color }}>
      {pct > 0 ? '+' : ''}
      {pct}%
    </span>
  );
}

function Odds({ label, color, children }: { label: string; color?: string; children: React.ReactNode }) {
  return (
    <span className="text-right font-mono text-sm tabular-nums" style={{ color }}>
      {children}
      <span className="block text-[10px] uppercase tracking-wide text-[var(--muted)]">{label}</span>
    </span>
  );
}

/** Ticker-style: one line per market. Everything but the live odds comes from the list. */
function OpenMarketRow({ market, now }: { market: WatchedMarket; now: number }) {
  const { data: price } = useQuery({
    queryKey: ['price', market.contractId],
    queryFn: () => api.getPrice(market.contractId),
    refetchInterval: 15_000,
  });
  return (
    <Link href={`/market/${market.contractId}`} className={ROW}>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">XLM ≥ {centsToUsd(market.strikePriceCents)}</span>
        <span className="block truncate text-xs text-[var(--muted)]">closes in {formatCountdown(market.expiry, now)}</span>
      </span>
      <Odds label="Yes" color="var(--yes)">
        {price ? `${Math.round(price.yesBps / 100)}%` : '—'}
      </Odds>
      <Odds label="No" color="var(--no)">
        {price ? `${Math.round(price.noBps / 100)}%` : '—'}
      </Odds>
      <Odds label="Chg">
        <ChangeCell yesBpsChange={price?.yesBpsChange} />
      </Odds>
    </Link>
  );
}

function ClosedMarketRow({ market }: { market: WatchedMarket }) {
  return (
    <Link href={`/market/${market.contractId}`} className={ROW}>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">XLM ≥ {centsToUsd(market.strikePriceCents)}</span>
        <span className="block truncate text-xs text-[var(--muted)]">closed {formatDateTime(market.expiry * 1000)}</span>
      </span>
      {/* Past expiry the backend still says "watching" until the result lands. */}
      <Badge tone={market.status === 'watching' ? 'warn' : statusTone(market.status)}>
        {market.status === 'watching' ? 'Settling' : statusLabel(market.status)}
      </Badge>
    </Link>
  );
}

/** Every market: open ones first, closed ones folded away until asked for. */
export default function AllMarketsPage() {
  const { data: markets, error, isFetching, refetch } = useQuery({
    queryKey: ['markets'],
    queryFn: api.listMarkets,
    refetchInterval: 30_000,
  });
  const [closedShown, setClosedShown] = useState(0);
  const now = useNow();

  const open = markets ? rankMarkets(markets, now) : [];
  const closed = (markets ?? []).filter((m) => !isTradable(m, now)).sort((a, b) => b.expiry - a.expiry);

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold">All markets</h1>
      <p className="mb-6 text-sm text-[var(--muted)]">Will XLM be at or above this price when the market closes?</p>

      {!markets && error && (
        <ErrorState
          title="Couldn't load markets"
          detail={messageFromApiError(error)}
          onRetry={() => void refetch()}
          retrying={isFetching}
        />
      )}
      {!markets && !error && (
        <Loading label="Loading markets" className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </Loading>
      )}

      {markets && (
        <>
          {open.length === 0 ? (
            <NoOpenMarkets />
          ) : (
            <Card className="divide-y divide-[var(--line)] overflow-hidden">
              {open.map((m) => (
                <OpenMarketRow key={m.contractId} market={m} now={now} />
              ))}
            </Card>
          )}

          {closed.length > 0 && (
            <section className="mt-8" aria-labelledby="closed-markets">
              <h2 id="closed-markets" className="mb-3 text-lg font-semibold">
                Past markets <span className="font-normal text-[var(--muted)]">({closed.length})</span>
              </h2>
              {closedShown > 0 && (
                <Card className="mb-3 divide-y divide-[var(--line)] overflow-hidden">
                  {closed.slice(0, closedShown).map((m) => (
                    <ClosedMarketRow key={m.contractId} market={m} />
                  ))}
                </Card>
              )}
              {closedShown < closed.length && (
                <Button variant="outline" onClick={() => setClosedShown((n) => n + PAGE_SIZE)}>
                  {closedShown === 0 ? 'Show past markets' : 'Show more'}
                </Button>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
