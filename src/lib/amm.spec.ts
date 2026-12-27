import { describe, expect, it } from 'vitest';
import { estimateBuyOut, estimateSellOut, isqrt, maxSellable, withSlippageTolerance } from './amm';

describe('estimateBuyOut', () => {
  it('matches the contract\'s own cpmm_out formula by hand', () => {
    // Cross-checked by hand against the contract's own cpmm_out formula:
    // pool_yes=pool_no=10_000, fee=100bps (1%), buy 1000 YES.
    // effective_in = 1000 - 1000*100/10000 = 990
    // k = 10_000*10_000 = 100_000_000
    // new_reserve_in = 10_000+990 = 10_990
    // new_reserve_out = 100_000_000 / 10_990 = 9_099 (floor)
    // amount_out = 10_000 - 9_099 = 901
    expect(estimateBuyOut('Yes', 1_000n, 10_000n, 10_000n, 100)).toBe(901n);
  });

  it('mirrors YES/NO symmetrically against a symmetric pool', () => {
    expect(estimateBuyOut('No', 1_000n, 10_000n, 10_000n, 100)).toBe(901n);
  });

  it('gives a larger trade a worse per-unit price (real slippage, not a flat rate)', () => {
    const smallOut = estimateBuyOut('Yes', 100n, 10_000n, 10_000n, 100);
    const bigOut = estimateBuyOut('Yes', 10_000n, 10_000n, 10_000n, 100);
    // Compare output-per-collateral ratios without floating point:
    // smallOut/100 vs bigOut/10_000, cross-multiplied.
    expect(smallOut * 10_000n > bigOut * 100n).toBe(true);
  });
});

describe('withSlippageTolerance', () => {
  it('applies a bps tolerance as a floor under an estimate', () => {
    expect(withSlippageTolerance(901n, 200)).toBe((901n * 9_800n) / 10_000n);
  });

  it('is a no-op at 0% tolerance', () => {
    expect(withSlippageTolerance(901n, 0)).toBe(901n);
  });
});

describe('estimateSellOut', () => {
  // Produced by compiling the deployed contract's own `cpmm_sell_out` and
  // `apply_fee` (polaris-contracts e8c3ad4) and running them on random input.
  it.each([
    [595n, 749n, 712n, 106, 302n],
    [21335n, 987718n, 1066281n, 277, 873532n],
    [1282567880n, 1258319347n, 3714320402n, 305, 857468240n],
    [15338982170786n, 9807771618081n, 36782454193207n, 326, 6426734926882n],
  ])('matches the contract for pools %s/%s selling %s at %s bps', (own, other, shares, fee, expected) => {
    expect(estimateSellOut('Yes', shares, own, other, fee)).toBe(expected);
    expect(estimateSellOut('No', shares, other, own, fee)).toBe(expected);
  });

  it('pays nothing for nothing, or for dust', () => {
    expect(estimateSellOut('Yes', 0n, 10_000n, 10_000n, 100)).toBe(0n);
    expect(estimateSellOut('Yes', 1n, 10_000n, 10_000n, 100)).toBe(0n);
  });

  it('never makes a round trip profitable', () => {
    const pool = 1_000_000_000n;
    for (const spend of [10_000_000n, 100_000_000n, 900_000_000n]) {
      const bonus = estimateBuyOut('Yes', spend, pool, pool, 100);
      // Pools after the buy, as the contract leaves them.
      expect(estimateSellOut('Yes', spend + bonus, pool - bonus, pool + spend, 100)).toBeLessThan(spend);
    }
  });
});

describe('isqrt', () => {
  it('floors', () => {
    expect([0n, 1n, 2n, 3n, 4n, 8n, 9n].map(isqrt)).toEqual([0n, 1n, 1n, 1n, 2n, 2n, 3n]);
    const big = 123_456_789_012_345_678n;
    expect(isqrt(big * big)).toBe(big);
    expect(isqrt(big * big - 1n)).toBe(big - 1n);
  });
});

describe('maxSellable', () => {
  const depthOk = (shares: bigint) => estimateSellOut('Yes', shares, 1_000_000n, 1_000_000n, 100) * 2n < 1_000_000n;

  it('is the whole balance when the pool is deep enough', () => {
    expect(maxSellable('Yes', 5_000n, 1_000_000n, 1_000_000n, 100)).toBe(5_000n);
  });

  it('is exactly the last amount the contract accepts when it is not', () => {
    const max = maxSellable('Yes', 10_000_000n, 1_000_000n, 1_000_000n, 100);
    expect(max).toBeLessThan(10_000_000n);
    expect(depthOk(max)).toBe(true);
    expect(depthOk(max + 1n)).toBe(false);
  });

  it('is 0 with nothing to sell, or an empty pool', () => {
    expect(maxSellable('No', 0n, 1_000n, 1_000n, 100)).toBe(0n);
    expect(maxSellable('Yes', 100n, 0n, 0n, 100)).toBe(0n);
  });
});
