'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { centsToUsd, statusLabel } from '@/lib/format';
import { qk } from '@/lib/query-keys';
import { useCountdown } from '@/lib/use-countdown';
import { useWatchlist } from '@/lib/watchlist';
import { useCountdown } from '@/lib/use-countdown';
import { cn } from '@/lib/cn';
import { ChgCell, StarButton } from '@/components/market-list-row';

function statusTone(status: string): 'yes' | 'no' | 'warn' | 'neutral' {
  if (status === 'settled') return 'yes';
  if (status === 'cancelled') return 'no';
  if (status === 'pending') return 'warn';
  return 'neutral';
}

/**
 * A dense, ticker-style row rather than the old card grid — one line per
 * market, right-aligned tabular odds instead of a full odds bar, so a
 * growing list of markets scans like a watchlist instead of a stack of
 * tiles. "Chg" is the YES odds' real move against `polaris-oracle`'s
 * recorded history (default a 1h lookback) — see `ChgCell`'s doc comment
 * for the null-vs-zero distinction.
 */
function MarketRow({
  contractId,
  watched,
  onToggleWatch,
}: {
  contractId: string;
  watched: boolean;
  onToggleWatch: () => void;
}) {
  const { data: market } = useQuery({
    queryKey: qk.market.detail(contractId),
    queryFn: () => api.getMarket(contractId),
  });
  const { data: price } = useQuery({
    queryKey: qk.market.price(contractId),
    queryFn: () => api.getPrice(contractId),
    enabled: market?.status === 'watching',
    refetchInterval: 15_000,
  });

  const isOpen = market?.status === 'watching';
  const countdown = useCountdown(isOpen ? market?.expiry : undefined);

  if (!market) return null;

  const yesPct = price ? Math.round(price.yesBps / 100) : undefined;
  const noPct = price ? Math.round(price.noBps / 100) : undefined;

  return (
    // The star and the row link are siblings in a flex row, so their boxes
    // never overlap. The left padding is 6px less than the old 32px star had,
    // which keeps the glyph's centre where it was now that the box is 44px.
    <div className="flex items-center pl-0.5 sm:pl-1.5">
      <StarButton watched={watched} onToggle={onToggleWatch} label={`XLM/USD ≥ ${centsToUsd(market.strikePriceCents)}`} />
      <Link
        href={`/market/${contractId}`}
        className="grid min-w-0 flex-1 grid-cols-[auto_1fr_auto_auto_auto_auto] items-center gap-x-3 px-2 py-3 transition-colors hover:bg-[var(--surface-2)] sm:gap-x-5 sm:px-3 sm:pr-5"
      >
        <span
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
          style={{ background: isOpen ? 'var(--brand-gradient)' : 'var(--faint)' }}
        >
          XL
        </span>

        <span className="min-w-0">
          <span className="block truncate font-semibold">XLM/USD</span>
          <span className="block truncate text-xs text-[var(--muted)]">
            ≥ {centsToUsd(market.strikePriceCents)}
          </span>
        </span>

        <span className="text-right font-mono text-sm tabular-nums">
          {yesPct !== undefined ? (
            <span style={{ color: 'var(--yes)' }}>{yesPct}%</span>
          ) : (
            <span className="text-[var(--faint)]">—</span>
          )}
          <span className="block text-[10px] uppercase tracking-wide text-[var(--faint)]">Yes</span>
        </span>

        <span className="text-right font-mono text-sm tabular-nums">
          {noPct !== undefined ? (
            <span style={{ color: 'var(--no)' }}>{noPct}%</span>
          ) : (
            <span className="text-[var(--faint)]">—</span>
          )}
          <span className="block text-[10px] uppercase tracking-wide text-[var(--faint)]">No</span>
        </span>

        <span className="text-right font-mono text-sm tabular-nums">
          <ChgCell yesBpsChange={price?.yesBpsChange} />
          <span className="block text-[10px] uppercase tracking-wide text-[var(--faint)]">Chg</span>
        </span>

        <span className="hidden text-right sm:block">
          <Badge tone={statusTone(market.status)}>{statusLabel(market.status)}</Badge>
          <span className="mt-1 block text-xs text-[var(--muted)]">
            {isOpen ? countdown : 'closed'}
          </span>
        </span>
      </Link>
    </div>
  );
}

type ListFilter = 'all' | 'watchlist';

/**
 * The full-list view — every market, every status. Not the primary landing
 * experience (see `(app)/page.tsx`'s curated single-market view), but nothing
 * was removed: this is the "browse everything" fallback, a watchlist-style
 * list with a localStorage-backed star per market and an All / Watchlist
 * filter (#45).
 */
export default function AllMarketsPage() {
  const {
    data: markets,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['markets'],
    queryFn: api.listMarkets,
    refetchInterval: 30_000,
  });
  const { ids: watchedIds, isWatched, toggle } = useWatchlist();
  const [filter, setFilter] = useState<ListFilter>('all');

  const visible = markets && filter === 'watchlist' ? markets.filter((m) => isWatched(m.contractId)) : markets;

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold">All markets</h1>
      <p className="mb-4 text-sm text-[var(--muted)]">Every XLM/USD market, open or closed.</p>

      <div className="mb-4 inline-flex rounded-lg border border-[var(--line)] p-0.5" role="group" aria-label="Filter markets">
        {(['all', 'watchlist'] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            aria-pressed={filter === f}
            className={cn(
              'rounded-md px-3 py-1 text-xs font-semibold transition-colors',
              filter === f ? 'bg-[var(--surface-2)] text-[var(--ink)]' : 'text-[var(--muted)] hover:text-[var(--ink)]',
            )}
          >
            {f === 'all' ? 'All' : `★ Watchlist (${watchedIds.length})`}
          </button>
        ))}
      </div>

      {isLoading && <p className="text-sm text-[var(--muted)]">Loading markets…</p>}
      {error && (
        <p className="text-sm text-[var(--no)]">
          Couldn&rsquo;t reach the backend: {(error as Error).message}
        </p>
      )}
      {markets && markets.length === 0 && (
        <p className="text-sm text-[var(--muted)]">No markets yet — an admin can create one from /admin/create.</p>
      )}
      {markets && markets.length > 0 && visible && visible.length === 0 && (
        <p className="text-sm text-[var(--muted)]">
          Nothing on your watchlist yet — tap the ☆ next to a market to track it.
        </p>
      )}

      {visible && visible.length > 0 && (
        <Card className="overflow-hidden">
          <div className="flex border-b border-[var(--line)] pl-0.5 sm:pl-1.5">
            {/* Same width as StarButton's 44px box, so the columns line up. */}
            <span className="w-11 shrink-0" aria-hidden="true" />
            <div className="grid min-w-0 flex-1 grid-cols-[auto_1fr_auto_auto_auto_auto] gap-x-3 px-2 py-2 text-[10px] font-semibold uppercase tracking-wide text-[var(--faint)] sm:gap-x-5 sm:px-3 sm:pr-5">
              <span className="w-8" />
              <span>Market</span>
              <span className="text-right">Yes</span>
              <span className="text-right">No</span>
              <span className="text-right">Chg</span>
              <span className="hidden text-right sm:block">Status</span>
            </div>
          </div>
          <div className="divide-y divide-[var(--line)]">
            {visible.map((m) => (
              <MarketRow
                key={m.contractId}
                contractId={m.contractId}
                watched={isWatched(m.contractId)}
                onToggleWatch={() => toggle(m.contractId)}
              />
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
