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
 * Verified with `scripts/verify-amm-math.mts` against the same formula.
 *
 * ## What `min_shares_out` is compared against
 *
 * `buy(user, prediction, collateral_amount, min_shares_out)` in both
 * `contracts/market/src/lib.rs` (L883-947) and
 * `contracts/perpetual/src/lib.rs` (L638-685) of `polaris-contracts`
 * (checked at commit 292a276d86d808cb240842385b8d77c71ac92b6c) does:
 *
 * ```rust
 * let amount_out = cpmm_out(reserve_in, reserve_out, apply_fee(collateral_amount, fee_bps));
 * if amount_out < min_shares_out { return Err(Error::SlippageExceeded); }
 * // … split mints `collateral_amount` of each side, swap adds `amount_out` …
 * Ok(collateral_amount + amount_out)
 * ```
 *
 * So `min_shares_out` is a floor on the **swap leg only** (`amount_out`,
 * what {@link estimateBuyOut} returns), not on the total shares the call
 * returns (`collateral_amount + amount_out`). A floor computed from the
 * total sits roughly `collateral_amount` above anything achievable and
 * makes every buy revert. Use {@link buyQuote}, which computes the floor
 * from the right quantity, instead of calling {@link withSlippageTolerance}
 * from a buy path.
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

/**
 * Mirrors the contract's pool-depth guard on `buy`: the bonus shares
 * (`amount_out`) must stay strictly below half of the pool reserve on the
 * output side, otherwise the contract reverts with `PoolDepthExceeded`.
 */
export function exceedsPoolDepth(
  prediction: 'Yes' | 'No',
  collateralAmount: bigint,
  poolYes: bigint,
  poolNo: bigint,
  feeBps: number,
): boolean {
  const reserveOut = prediction === 'Yes' ? poolYes : poolNo;
  const amountOut = estimateBuyOut(prediction, collateralAmount, poolYes, poolNo, feeBps);
  return amountOut * 2n >= reserveOut;
}

/**
 * Largest `collateralAmount` (in stroops) that `exceedsPoolDepth` still
 * accepts for this pool. Found by search over the exact integer swap math,
 * so it stays consistent with the contract's floor division rather than
 * an approximate closed form. Returns 0n if even the smallest amount is over.
 */
export function maxPoolDepthCollateral(
  prediction: 'Yes' | 'No',
  poolYes: bigint,
  poolNo: bigint,
  feeBps: number,
): bigint {
  const exceeds = (amount: bigint) => exceedsPoolDepth(prediction, amount, poolYes, poolNo, feeBps);
  if (exceeds(1n)) return 0n;
  let hi = 1n;
  while (!exceeds(hi)) hi *= 2n;
  let lo = hi / 2n;
  while (hi - lo > 1n) {
    const mid = (lo + hi) / 2n;
    if (exceeds(mid)) hi = mid;
    else lo = mid;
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

/** 2%: how much worse than the click-time quote a buy's swap leg may fill before the contract reverts it instead of accepting the worse price. */
export const SLIPPAGE_TOLERANCE_BPS = 200;

export interface BuyQuote {
  /** Bonus shares from the AMM swap: the contract's `amount_out`. */
  swapOut: bigint;
  /** Total shares of the chosen side the buy is expected to return (`collateral_amount + amount_out`). */
  sharesOut: bigint;
  /** The `min_shares_out` to submit: a slippage floor on the swap leg, the quantity the contract compares it against. */
  minSharesOut: bigint;
  /**
   * The least total shares the buy can return without reverting:
   * `collateral_amount + minSharesOut`. This is what to show as "minimum
   * received", since it is the guarantee the submitted `minSharesOut`
   * actually enforces, in the same units as `sharesOut`.
   */
  minReceived: bigint;
}

/**
 * Quote for `buy(prediction, collateralAmount)`: expected total shares and
 * the `min_shares_out` floor to submit. Every buy path should get its floor
 * from here (see the module doc comment for the contract semantics).
 */
export function buyQuote(
  prediction: 'Yes' | 'No',
  collateralAmount: bigint,
  pools: { poolYes: bigint | string; poolNo: bigint | string },
  feeBps: number,
  toleranceBps: number = SLIPPAGE_TOLERANCE_BPS,
): BuyQuote {
  const swapOut = estimateBuyOut(
    prediction,
    collateralAmount,
    BigInt(pools.poolYes),
    BigInt(pools.poolNo),
    feeBps,
  );
  const minSharesOut = withSlippageTolerance(swapOut, toleranceBps);
  return {
    swapOut,
    sharesOut: collateralAmount + swapOut,
    minSharesOut,
    minReceived: collateralAmount + minSharesOut,
  };
}
