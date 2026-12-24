import type { WatchedMarket } from '@/lib/api';

/**
 * The single rollover check (#248). A `?rolloverFrom=` id is untrusted: it is
 * only honoured when it names a market the backend tracks that is a real
 * predecessor of `market`, i.e. a different contract on the same feed, already
 * terminal, and created earlier. This is the relationship `useNextRound`
 * defines. Anything else would let a crafted link trigger a redeem on an
 * arbitrary contract.
 */
export function isValidRolloverPredecessor(
  candidate: Pick<WatchedMarket, 'contractId' | 'feedId' | 'status' | 'createdAt'> | null | undefined,
  market: Pick<WatchedMarket, 'contractId' | 'feedId' | 'createdAt'> | null | undefined,
): boolean {
  if (!candidate || !market) return false;
  return (
    candidate.contractId !== market.contractId &&
    candidate.feedId === market.feedId &&
    (candidate.status === 'settled' || candidate.status === 'cancelled') &&
    new Date(candidate.createdAt).getTime() < new Date(market.createdAt).getTime()
  );
}
