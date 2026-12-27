import type { WatchedMarket } from './api';

/**
 * Whether a market can be traded right now. `status` alone isn't enough: it
 * stays `'watching'` from expiry until the settlement lands, and the
 * contract refuses trades for that whole stretch.
 */
export function isTradable(market: WatchedMarket, nowMs: number): boolean {
  return market.status === 'watching' && market.expiry * 1000 > nowMs;
}

/**
 * Ranks open markets for the curated single-market homepage — soonest to
 * expire first. Deliberately simple for v1: "something is always about to
 * resolve" is the pacing this creates, and it needs no data this page
 * doesn't already fetch (no volume/analytics backend yet — see the top-level
 * README's "what's left" list). Closed markets never rank; the homepage
 * only ever features something a visitor can actually trade. Pass `nowMs`
 * to also drop markets that expired but haven't settled yet.
 */
export function rankMarkets(markets: WatchedMarket[], nowMs = 0): WatchedMarket[] {
  return markets
    .filter((m) => isTradable(m, nowMs))
    .sort((a, b) => a.expiry - b.expiry);
}
