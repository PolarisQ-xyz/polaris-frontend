import { useEffect, useState } from 'react';
import { formatCountdown } from '@/lib/format';

const HOUR_MS = 3_600_000;

/**
 * Live "closes in …" label. Re-renders on a timer so the text moves without
 * waiting for a React Query refetch: every second in the final hour, every
 * minute before that. Pass `undefined` for a market that isn't open — no
 * timer runs, and the returned string is empty. The timer also stops once
 * the expiry has passed.
 *
 * `now` is state, updated only from timer callbacks, and the label is
 * derived from it, so render never reads the clock (#294).
 */
export function useCountdown(expiryUnixSecs: number | undefined): string {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (expiryUnixSecs === undefined) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      const remainingMs = expiryUnixSecs * 1000 - t;
      if (remainingMs <= 0) return;
      timer = setTimeout(tick, remainingMs < HOUR_MS ? 1_000 : 60_000);
    };
    // First tick right away: `now` may date from mount, long before this
    // expiry arrived (e.g. after a slow market fetch).
    timer = setTimeout(tick, 0);
    return () => clearTimeout(timer);
  }, [expiryUnixSecs]);

  return expiryUnixSecs === undefined ? '' : formatCountdown(expiryUnixSecs * 1000 - now);
}
