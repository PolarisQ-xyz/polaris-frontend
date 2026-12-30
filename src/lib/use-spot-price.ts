import { useQuery } from '@tanstack/react-query';
import { api } from './api';

/** The feed updates every five minutes. Much older than that, "now" would be untrue. */
const STALE_AFTER_SECS = 20 * 60;

/** Today's XLM price in dollars, or null when there isn't a fresh one. Always optional: nothing may wait for it. */
export function useSpotPrice(nowMs: number): string | null {
  const { data } = useQuery({ queryKey: ['spot'], queryFn: api.getSpotPrice, refetchInterval: 60_000, retry: 1 });
  return data && Number(data.usd) > 0 && nowMs / 1000 - data.at < STALE_AFTER_SECS ? data.usd : null;
}
