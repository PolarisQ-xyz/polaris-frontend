import { estimateBuyOut, estimateSellOut, exceedsPoolDepth, withSlippageTolerance } from './amm';
import { parseXlmAmount, stroopsToXlm } from './format';

/** 2% — how much worse a fill is allowed to be than the quote on screen before the trade reverts instead of silently eating the difference. */
export const SLIPPAGE_TOLERANCE_BPS = 200;

export type Side = 'Yes' | 'No';

export interface QuoteInput {
  mode: 'buy' | 'sell';
  side: Side;
  amount: string;
  poolYes: bigint;
  poolNo: bigint;
  feeBps: number;
  /** Spendable XLM. `null` while unknown, which never blocks: the network checks again anyway. */
  balance: bigint | null;
  /** Shares held on `side`. */
  held: bigint;
}

export type Quote =
  | {
      ok: true;
      amount: bigint;
      /** Buy: shares received, each paying 1 XLM if `side` wins. Sell: XLM received. */
      receive: bigint;
      /** The worst `receive` that still goes through. */
      atLeast: bigint;
      args: Record<string, string>;
    }
  | {
      ok: false;
      message: string;
      /** Nothing typed yet. Not worth showing as an error. */
      pristine?: boolean;
      shortOfXlm?: boolean;
    };

/** Everything that can be known to be wrong with a trade before asking for a signature, and the exact contract arguments if nothing is. */
export function quoteTrade(q: QuoteInput): Quote {
  const parsed = parseXlmAmount(q.amount);
  if (!parsed.ok) return { ok: false, message: parsed.message, pristine: parsed.reason === 'empty' };
  const amount = parsed.stroops;
  const own = q.side === 'Yes' ? q.poolYes : q.poolNo;
  const other = q.side === 'Yes' ? q.poolNo : q.poolYes;

  if (q.mode === 'buy') {
    if (q.balance !== null && amount > q.balance) {
      return { ok: false, message: `You have ${stroopsToXlm(q.balance)} XLM. Enter a smaller amount.`, shortOfXlm: true };
    }
    // `buy` mints `amount` shares outright and swaps the unwanted side for
    // `bonus` more. Its `min_shares_out` guards only that swap.
    const bonus = estimateBuyOut(q.side, amount, q.poolYes, q.poolNo, q.feeBps);
    if (exceedsPoolDepth(bonus, own)) {
      return { ok: false, message: 'That is too large for this market right now. Try a smaller amount.' };
    }
    const minBonus = withSlippageTolerance(bonus, SLIPPAGE_TOLERANCE_BPS);
    return {
      ok: true,
      amount,
      receive: amount + bonus,
      atLeast: amount + minBonus,
      args: { prediction: q.side, collateral_amount: amount.toString(), min_shares_out: minBonus.toString() },
    };
  }

  if (amount > q.held) {
    return { ok: false, message: `You have ${stroopsToXlm(q.held)} ${q.side.toUpperCase()} shares to sell.` };
  }
  const receive = estimateSellOut(q.side, amount, q.poolYes, q.poolNo, q.feeBps);
  if (exceedsPoolDepth(receive, other)) {
    return { ok: false, message: 'That is too large to sell at once right now. Try a smaller amount.' };
  }
  const atLeast = withSlippageTolerance(receive, SLIPPAGE_TOLERANCE_BPS);
  // The contract refuses a payout of 0, and a floor of 0 is no protection at all.
  if (atLeast <= 0n) return { ok: false, message: 'That is too small to sell.' };
  return {
    ok: true,
    amount,
    receive,
    atLeast,
    args: { prediction: q.side, shares_in: amount.toString(), min_collateral_out: atLeast.toString() },
  };
}
