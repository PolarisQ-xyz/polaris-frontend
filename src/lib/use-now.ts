import { useEffect, useState } from 'react';

/** The current time, re-rendering every `intervalMs` — so countdowns count and a market closes on screen when it closes on-chain. */
export function useNow(intervalMs = 5_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}
