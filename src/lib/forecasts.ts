import type { MarketStatus } from './portfolio';
import type { Side } from './quote';

/** How sure someone can say they are. No 100%: nothing about a price is certain. */
export const SURE_LEVELS = [50, 60, 70, 80, 90, 99] as const;

/** Finished forecasts needed before saying anything about someone's judgement. */
export const ENOUGH = 10;
/** Gap between said and right, in points, that is worth mentioning. Smaller ones are mostly luck at this size. */
const GAP = 15;

export interface Forecast {
  contractId: string;
  side: Side;
  /** Percent. */
  sure: number;
}

/**
 * Kept on this device only. The contract knows which side was bought, not how
 * sure the person was, and a student's self-assessment has no reason to leave
 * their browser.
 */
const storageKey = (address: string) => `polaris.forecasts.${address}`;

export function loadForecasts(address: string): Forecast[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(storageKey(address)) ?? '[]') as unknown;
    if (!Array.isArray(list)) return [];
    return list.filter(
      (f): f is Forecast =>
        typeof f?.contractId === 'string' &&
        (f.side === 'Yes' || f.side === 'No') &&
        (SURE_LEVELS as readonly number[]).includes(f.sure),
    );
  } catch {
    return [];
  }
}

/** One per market: changing your mind replaces what you said before. Newest first. */
export function rememberForecast(address: string, forecast: Forecast): void {
  try {
    const rest = loadForecasts(address).filter((f) => f.contractId !== forecast.contractId);
    window.localStorage.setItem(storageKey(address), JSON.stringify([forecast, ...rest].slice(0, 200)));
  } catch {
    // Storage is full or blocked. The trade itself is unaffected.
  }
}

/** Whether it came true, or null if the market has no result to judge it by. */
export function cameTrue(side: Side, status: MarketStatus): boolean | null {
  if (status === 'ResolvedYes') return side === 'Yes';
  if (status === 'ResolvedNo') return side === 'No';
  return null;
}

/** How often, in percent, this must come true just to get the stake back. Rounded up, so it never flatters the price. */
export function breakEvenPercent(pay: bigint, receive: bigint): number {
  if (receive <= 0n) return 100;
  return Number((pay * 100n + receive - 1n) / receive);
}

export interface TrackRecord {
  finished: number;
  right: number;
  /** Average of what was said, in percent. */
  said: number;
  levels: { sure: number; right: number; of: number }[];
  verdict: 'early' | 'too-sure' | 'not-sure-enough' | 'close';
}

export function trackRecord(results: { sure: number; right: boolean }[]): TrackRecord {
  const finished = results.length;
  const right = results.filter((r) => r.right).length;
  const said = finished ? results.reduce((sum, r) => sum + r.sure, 0) / finished : 0;
  const gap = finished ? said - (right / finished) * 100 : 0;
  return {
    finished,
    right,
    said: Math.round(said),
    levels: SURE_LEVELS.map((sure) => {
      const at = results.filter((r) => r.sure === sure);
      return { sure, right: at.filter((r) => r.right).length, of: at.length };
    }).filter((l) => l.of > 0),
    verdict: finished < ENOUGH ? 'early' : gap >= GAP ? 'too-sure' : gap <= -GAP ? 'not-sure-enough' : 'close',
  };
}
