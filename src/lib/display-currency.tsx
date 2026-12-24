'use client';

import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatStroops, isDisplayCurrency, type DisplayCurrency } from '@/lib/format';
import { createLocalStorageStore } from '@/lib/local-storage-store';
import { qk } from '@/lib/query-keys';

/** localStorage key for the persisted display-currency preference (#47). */
export const DISPLAY_CURRENCY_KEY = 'polaris.displayCurrency';
export const DEFAULT_DISPLAY_CURRENCY: DisplayCurrency = 'xlm';

/** Storage can be unavailable (private mode, blocked site data) or hold junk; fall back to the default. */
export function readDisplayCurrency(storage?: Pick<Storage, 'getItem'>): DisplayCurrency {
  try {
    const store = storage ?? window.localStorage;
    const value = store.getItem(DISPLAY_CURRENCY_KEY);
    return isDisplayCurrency(value) ? value : DEFAULT_DISPLAY_CURRENCY;
  } catch {
    return DEFAULT_DISPLAY_CURRENCY;
  }
}

export function writeDisplayCurrency(currency: DisplayCurrency, storage?: Pick<Storage, 'setItem'>): void {
  try {
    (storage ?? window.localStorage).setItem(DISPLAY_CURRENCY_KEY, currency);
  } catch {
    // The preference still applies for this session.
  }
}

/** Accept only a positive finite `priceCents` from the (typed) XLM/USD ticker. */
export function parsePriceCents(ticker: unknown): number | null {
  if (typeof ticker !== 'object' || ticker === null) return null;
  const cents = (ticker as { priceCents?: unknown }).priceCents;
  return typeof cents === 'number' && Number.isFinite(cents) && cents > 0 ? cents : null;
}

/** `loading` while the rate is being fetched, `unavailable` once the feed has failed or returned no usable price. */
export type RateStatus = 'loading' | 'ready' | 'unavailable';

interface DisplayCurrencyValue {
  currency: DisplayCurrency;
  setCurrency: (currency: DisplayCurrency) => void;
  /** XLM/USD in cents, only fetched while `usd` is selected; null until known. */
  xlmUsdCents: number | null;
  rateStatus: RateStatus;
}

// Outside the provider (e.g. isolated component specs) everything renders in XLM, as before.
const DisplayCurrencyContext = createContext<DisplayCurrencyValue>({
  currency: DEFAULT_DISPLAY_CURRENCY,
  setCurrency: () => {},
  xlmUsdCents: null,
  rateStatus: 'unavailable',
});

const displayCurrencyStore = createLocalStorageStore(DISPLAY_CURRENCY_KEY);

export function DisplayCurrencyProvider({ children }: { children: React.ReactNode }) {
  // The default during SSR and hydration (so server and first client render
  // match), then the stored preference. Stays in sync with other tabs through
  // the `storage` event; see `local-storage-store.ts`.
  const stored = useSyncExternalStore(
    displayCurrencyStore.subscribe,
    displayCurrencyStore.getSnapshot,
    displayCurrencyStore.getServerSnapshot,
  );
  const currency: DisplayCurrency = isDisplayCurrency(stored) ? stored : DEFAULT_DISPLAY_CURRENCY;

  const setCurrency = useCallback((next: DisplayCurrency) => {
    displayCurrencyStore.set(next);
  }, []);

  // Rate source: the price feed of any listed market (every market is XLM/USD).
  const { data: markets, isError: marketsFailed, isSuccess: marketsLoaded } = useQuery({
    queryKey: ['markets'],
    queryFn: api.listMarkets,
    enabled: currency === 'usd',
  });
  const feedId = markets?.[0]?.feedId;
  const { data: ticker, isError: tickerFailed, isSuccess: tickerLoaded } = useQuery({
    queryKey: ['display-currency-rate', feedId],
    queryFn: () => api.getTickerPrice(String(feedId)),
    enabled: currency === 'usd' && feedId !== undefined,
    refetchInterval: 60_000,
  });
  const xlmUsdCents = parsePriceCents(ticker);
  const rateStatus: RateStatus =
    xlmUsdCents !== null
      ? 'ready'
      : marketsFailed || (marketsLoaded && feedId === undefined) || tickerFailed || tickerLoaded
        ? 'unavailable'
        : 'loading';

  const value = useMemo(
    () => ({ currency, setCurrency, xlmUsdCents, rateStatus }),
    [currency, setCurrency, xlmUsdCents, rateStatus],
  );
  return <DisplayCurrencyContext.Provider value={value}>{children}</DisplayCurrencyContext.Provider>;
}

export function useDisplayCurrency(): DisplayCurrencyValue {
  return useContext(DisplayCurrencyContext);
}

/** `formatStroops` bound to the user's preference and the live XLM/USD rate. */
export function useFormatStroops(): (stroops: string | bigint) => string {
  const { currency, xlmUsdCents } = useDisplayCurrency();
  return useCallback((stroops) => formatStroops(stroops, currency, xlmUsdCents), [currency, xlmUsdCents]);
}
