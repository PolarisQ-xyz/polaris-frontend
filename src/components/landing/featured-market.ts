import type { WatchedMarket } from '@/lib/api';
import { rankMarkets } from '@/lib/rank-markets';

/** Soroban contract address. Checked because the id goes into an iframe URL. */
const CONTRACT_ID = /^C[A-Z2-7]{55}$/;

/**
 * The market to show on the landing page: the open one that closes soonest.
 * The API can still report a market as `watching` for a short time after it
 * expires, so expiry is checked too.
 */
export function pickOpenMarket(markets: WatchedMarket[], nowMs: number): WatchedMarket | null {
  return (
    rankMarkets(markets).find((m) => m.expiry * 1000 > nowMs && CONTRACT_ID.test(m.contractId)) ??
    null
  );
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** Resolves to null when nothing is open. Rejects when the market list is unreachable. */
export async function loadFeaturedMarket(
  listMarkets: () => Promise<WatchedMarket[]>,
  timeoutMs = 15_000,
): Promise<WatchedMarket | null> {
  return pickOpenMarket(await withTimeout(listMarkets(), timeoutMs), Date.now());
}
