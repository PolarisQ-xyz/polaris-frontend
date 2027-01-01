import { useCallback, useRef, useState } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { ApiError, isUnauthorized, mayHaveLanded } from './api';
import { callAsWallet, type TradePhase } from './passkey-wallet';
import { rememberContract, type ContractKind } from './portfolio-contracts';
import { messageFromApiError } from './user-messages';
import { useWallet } from './wallet-provider';
import type { StoredWallet } from './wallet-storage';
import { humanizeWebAuthnError } from './webauthn';

export interface TradeCall {
  contractId: string;
  fn: 'buy' | 'sell' | 'redeem';
  args: Record<string, string>;
}

export type TradeResult =
  | { tone: 'success'; text: string; txHash: string }
  /** `uncertain`: it may have gone through anyway. */
  | { tone: 'error' | 'uncertain'; text: string };

/** Query-key prefixes per contract kind, shared by every page that shows a market. */
export const QUERY_KEYS = {
  market: { market: 'market', state: 'state', price: 'price', fee: 'fee', position: 'position' },
  perpetual: {
    market: 'perpetual',
    state: 'perpetualState',
    price: 'perpetualPrice',
    fee: 'perpetualFee',
    position: 'perpetualPosition',
  },
} as const;

/** Everything a trade can change. Prefix keys, so every wallet-specific variant is covered. */
export async function refreshAfterTrade(queryClient: QueryClient, kind: ContractKind, contractId: string): Promise<void> {
  const keys = QUERY_KEYS[kind];
  await Promise.all(
    [
      [keys.state, contractId],
      [keys.price, contractId],
      [keys.fee, contractId],
      [keys.position, contractId],
      ['portfolio-row', kind, contractId],
      ['walletBalance'],
      ['portfolio-contracts'],
    ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
  );
}

/**
 * Runs one trade at a time and reports how it went in words fit for the
 * user. The lock is a ref because `disabled` only takes effect after a
 * render, and a second tap can arrive before that.
 */
export function useTrade(kind: ContractKind) {
  const queryClient = useQueryClient();
  const { expireSession } = useWallet();
  const lock = useRef(false);
  const [phase, setPhase] = useState<TradePhase | 'refreshing' | null>(null);
  const [result, setResult] = useState<TradeResult | null>(null);

  const run = useCallback(
    async (
      wallet: StoredWallet,
      call: TradeCall,
      successText: string,
      /** Runs first and must succeed: collecting last round's winnings to fund this forecast. */
      before?: TradeCall,
      /** Called as soon as the trade is known, or may turn out, to have gone through. Not after the refresh below: people close the page. */
      onLanded?: () => void,
    ): Promise<boolean> => {
      if (lock.current) return false;
      lock.current = true;
      setPhase('preparing');
      setResult(null);
      let collected = false;
      try {
        if (before) {
          await callAsWallet(wallet, before.contractId, before.fn, before.args, kind, setPhase);
          collected = true;
        }
        const { txHash } = await callAsWallet(wallet, call.contractId, call.fn, call.args, kind, setPhase);
        setResult({ tone: 'success', text: successText, txHash });
        onLanded?.();
        return true;
      } catch (err) {
        const text = err instanceof ApiError ? messageFromApiError(err, kind) : humanizeWebAuthnError(err, 'trade');
        const tone = mayHaveLanded(err) ? 'uncertain' : 'error';
        setResult({
          tone,
          text: collected ? `Your winnings were collected, but the new forecast wasn't confirmed. ${text}` : text,
        });
        if (isUnauthorized(err)) expireSession();
        // With winnings still uncollected, the trade itself was never sent.
        if (tone === 'uncertain' && (!before || collected)) onLanded?.();
        return false;
      } finally {
        // Also after failures: a lost answer may have been a success, and a
        // refused price means the numbers on screen are stale.
        setPhase('refreshing');
        rememberContract(wallet.address, { contractId: call.contractId, contractKind: kind });
        await Promise.all(
          [before, call].map((c) => c && refreshAfterTrade(queryClient, kind, c.contractId)),
        ).catch(() => {});
        setPhase(null);
        lock.current = false;
      }
    },
    [kind, queryClient, expireSession],
  );

  const clearResult = useCallback(() => setResult(null), []);
  return { run, phase, result, clearResult };
}
