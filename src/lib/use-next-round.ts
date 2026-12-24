import { useQuery } from '@tanstack/react-query';
import { api, type WatchedMarket } from './api';
import { RESOLUTION_POLL_MS } from './format';
import { qk } from '@/lib/query-keys';

/** Statuses for which a successor market may still appear. */
const TERMINAL_STATUSES: ReadonlySet<WatchedMarket['status']> = new Set(['settled', 'cancelled']);

/** How long after a market goes terminal we keep looking for its successor. */
const NEXT_ROUND_WINDOW_MS = 10 * 60 * 1000;

/** Backoff schedule: poll fast right after resolution, then slow down. */
const FAST_POLL_MS = RESOLUTION_POLL_MS; // 8s
const SLOW_POLL_MS = 30_000;
const FAST_POLL_WINDOW_MS = 2 * 60 * 1000;

/**
 * Once a market resolves, finds its auto-rolled successor if one has been
 * created yet — the newest still-`'watching'` market for the same feed,
 * created after this one (see `MarketFactoryService` in polaris-oracle).
 * Shared by `TradeCard` and the embed page rather than duplicated: they
 * stay separate components (different size/redeem/fallback constraints —
 * see `TradeCard`'s own doc comment), but this lookup is identical logic
 * either way.
 *
 * Only terminal markets (`settled`/`cancelled`) are polled, and only for a
 * bounded window after they went terminal: 8s for the first couple of
 * minutes, then 30s, then stop entirely. After the window, a window-focus
 * refetch is the only way a late successor is picked up.
 */
export function useNextRound(market: WatchedMarket | undefined): WatchedMarket | undefined {
  const isTerminal = !!market && TERMINAL_STATUSES.has(market.status);
  const terminalSince = market ? Date.parse(market.updatedAt) : NaN;
  const windowEndsAt = Number.isFinite(terminalSince) ? terminalSince + NEXT_ROUND_WINDOW_MS : NaN;

  const { data: feedMarkets } = useQuery({
    queryKey: qk.markets.byFeed(market?.feedId),
    queryFn: () => api.listMarketsForFeed(market!.feedId),
    enabled: isTerminal,
    refetchInterval: (query) => {
      if (!isTerminal || !market) return false;
      const found = query.state.data?.some((m) => m.status === 'watching' && m.createdAt > market.createdAt);
      if (found) return false;
      const now = Date.now();
      // No usable timestamp: don't poll indefinitely — rely on focus refetch.
      if (!Number.isFinite(windowEndsAt) || now >= windowEndsAt) return false;
      return now - terminalSince < FAST_POLL_WINDOW_MS ? FAST_POLL_MS : SLOW_POLL_MS;
    },
    refetchOnWindowFocus: isTerminal,
  });

  if (!market) return undefined;
  return feedMarkets?.find((m) => m.status === 'watching' && m.createdAt > market.createdAt);
}