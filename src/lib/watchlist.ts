import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { createLocalStorageStore } from './local-storage-store';

/** localStorage key for the market watchlist (#45): a JSON array of market contract ids. */
export const WATCHLIST_KEY = 'polaris.watchlist';

/** Stored data can be missing or junk; anything unreadable is an empty watchlist. */
export function parseWatchlist(raw: string | null): string[] {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return Array.from(new Set(parsed.filter((id): id is string => typeof id === 'string')));
  } catch {
    return [];
  }
}

/** Storage can be unavailable or hold junk; anything unreadable is an empty watchlist. */
export function readWatchlist(storage?: Pick<Storage, 'getItem'>): string[] {
  try {
    return parseWatchlist((storage ?? window.localStorage).getItem(WATCHLIST_KEY));
  } catch {
    return [];
  }
}

export function writeWatchlist(ids: string[], storage?: Pick<Storage, 'setItem'>): void {
  try {
    (storage ?? window.localStorage).setItem(WATCHLIST_KEY, JSON.stringify(ids));
  } catch {
    // The watchlist still works for this session.
  }
}

/** Pure toggle: returns a new list with `id` added or removed. */
export function toggleWatchlistId(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

const watchlistStore = createLocalStorageStore(WATCHLIST_KEY);

/**
 * The persisted watchlist. Empty during SSR and hydration (so server and
 * client markup match), then the stored list. Stays in sync with other tabs
 * through the `storage` event; see `local-storage-store.ts`.
 */
export function useWatchlist() {
  const raw = useSyncExternalStore(
    watchlistStore.subscribe,
    watchlistStore.getSnapshot,
    watchlistStore.getServerSnapshot,
  );
  const ids = useMemo(() => parseWatchlist(raw), [raw]);

  const toggle = useCallback((id: string) => {
    // Read the store, not `ids`, so a toggle made in another tab since the
    // last render isn't overwritten by stale state.
    const next = toggleWatchlistId(parseWatchlist(watchlistStore.getSnapshot()), id);
    watchlistStore.set(JSON.stringify(next));
  }, []);

  const isWatched = useCallback((id: string) => ids.includes(id), [ids]);
  return { ids, isWatched, toggle };
}
