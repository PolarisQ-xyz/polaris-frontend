/**
 * Client-side mirror of the market contract's constant-product swap math
 * (`cpmm_out` + `apply_fee` in `polaris-contracts`), used to give `buy` a
 * real slippage floor instead of accepting whatever price the pool happens
 * to be at by the time the transaction lands.
 *
 * Without this, `min_shares_out` had been hardcoded to `0` — literally no
 * slippage protection at all: a trade landing after the pool moved (a
 * concurrent trade, or a large trade against a shallow pool) would just
 * silently accept whatever price resulted, with no floor to reject it.
 */

export function applyFee(amount: bigint, feeBps: number): bigint {
  const fee = (amount * BigInt(feeBps)) / 10_000n;
  return amount - fee;
}

/** Constant-product swap output for `effectiveIn` against (reserveIn, reserveOut), floor division throughout — exact contract semantics. */
export function cpmmOut(reserveIn: bigint, reserveOut: bigint, effectiveIn: bigint): bigint {
  const k = reserveIn * reserveOut;
  const newReserveIn = reserveIn + effectiveIn;
  const newReserveOut = k / newReserveIn;
  return reserveOut - newReserveOut;
}

/**
 * Estimated `amount_out` for `buy(prediction, collateralAmount)` — the
 * bonus shares from swapping the unwanted side, on top of the
 * `collateralAmount` shares the implicit split always mints.
 */
export function estimateBuyOut(
  prediction: 'Yes' | 'No',
  collateralAmount: bigint,
  poolYes: bigint,
  poolNo: bigint,
  feeBps: number,
): bigint {
  const [reserveIn, reserveOut] = prediction === 'Yes' ? [poolNo, poolYes] : [poolYes, poolNo];
  const effectiveIn = applyFee(collateralAmount, feeBps);
  return cpmmOut(reserveIn, reserveOut, effectiveIn);
}

/** Floor integer square root — the contract's `isqrt`. */
export function isqrt(n: bigint): bigint {
  if (n < 2n) return n;
  let x = n;
  let y = x / 2n + (x & 1n);
  while (y < x) {
    x = y;
    y = (x + n / x) / 2n;
  }
  return x;
}

/**
 * Estimated collateral from `sell(prediction, sharesIn)`: the contract's
 * `cpmm_sell_out` on the post-fee amount. Unlike `buy`, this isn't a plain
 * swap — the contract swaps part of the shares and merges the rest in one
 * step, which is where the square root comes from.
 *
 * Mirrors the DEPLOYED contract (the last source before `pause` was added,
 * commit e8c3ad4 in `polaris-contracts`, which is what the interface of the
 * oracle's bundled `polaris_market.wasm` matches). `main` has since changed
 * `apply_fee` to round the fee up instead of down, which can lower the
 * result by one stroop — far inside the slippage tolerance.
 */
export function estimateSellOut(
  prediction: 'Yes' | 'No',
  sharesIn: bigint,
  poolYes: bigint,
  poolNo: bigint,
  feeBps: number,
): bigint {
  const [reserveIn, reserveOut] = prediction === 'Yes' ? [poolYes, poolNo] : [poolNo, poolYes];
  const effectiveIn = applyFee(sharesIn, feeBps);
  const s = reserveIn + effectiveIn + reserveOut;
  const p = effectiveIn * reserveOut;
  const disc = s * s - 4n * p;
  return (s - isqrt(disc > 0n ? disc : 0n)) / 2n;
}

/**
 * Both `buy` and `sell` revert with `PoolDepthExceeded` when the payout
 * leaves the pool with half or less of the reserve it comes out of.
 */
export function exceedsPoolDepth(amountOut: bigint, reserveOut: bigint): boolean {
  return amountOut * 2n >= reserveOut;
}

/** The most of `balance` that one `sell` can take: all of it, unless the pool is too shallow. */
export function maxSellable(
  prediction: 'Yes' | 'No',
  balance: bigint,
  poolYes: bigint,
  poolNo: bigint,
  feeBps: number,
): bigint {
  const reserveOut = prediction === 'Yes' ? poolNo : poolYes;
  const fits = (shares: bigint) =>
    !exceedsPoolDepth(estimateSellOut(prediction, shares, poolYes, poolNo, feeBps), reserveOut);
  if (balance <= 0n) return 0n;
  if (fits(balance)) return balance;
  // The payout never falls as shares rise, so the limit can be bisected.
  let lo = 0n;
  let hi = balance;
  while (hi - lo > 1n) {
    const mid = (lo + hi) / 2n;
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

/**
 * Applies a slippage tolerance (in bps, e.g. 200 = 2%) to an estimate to
 * get a `min_*_out` floor: if the actual on-chain result is worse than
 * this by the time the transaction lands, the call reverts instead of
 * silently accepting a worse price.
 */
export function withSlippageTolerance(estimate: bigint, toleranceBps: number): bigint {
  return (estimate * BigInt(10_000 - toleranceBps)) / 10_000n;
}
