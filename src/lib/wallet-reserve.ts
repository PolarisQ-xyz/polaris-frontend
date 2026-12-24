import type { StoredWallet } from '@/lib/freighter-wallet';

/**
 * Headroom kept back from a Freighter wallet's balance for its own network
 * fee when preflighting a buy (#251). Email (custodial) wallets don't pay
 * that fee themselves, so they need none. Shared by TradeCard and
 * PerpetualTradeCard so the two can't drift.
 */
export const FREIGHTER_FEE_RESERVE_STROOPS = 5_000_000n; // 0.5 XLM

export function feeReserveFor(kind: StoredWallet['kind'] | undefined): bigint {
  return kind === 'freighter' ? FREIGHTER_FEE_RESERVE_STROOPS : 0n;
}
