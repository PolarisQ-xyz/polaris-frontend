import { describe, expect, it } from 'vitest';
import fixture from './__fixtures__/amm-vectors.json';
import { buyQuote, estimateBuyOut, SLIPPAGE_TOLERANCE_BPS } from './amm';

describe('estimateBuyOut golden vectors (polaris-contracts ctf-math)', () => {
  it('records the contract commit it was generated from', () => {
    expect(fixture._provenance.commit).toMatch(/^[0-9a-f]{40}$/);
    expect(fixture.vectors.length).toBeGreaterThanOrEqual(50);
  });

  it.each(fixture.vectors)(
    'buy $prediction $amount @ yes=$poolYes no=$poolNo fee=$feeBps → $sharesOut',
    (v) => {
      const out = estimateBuyOut(
        v.prediction as 'Yes' | 'No',
        BigInt(v.amount),
        BigInt(v.poolYes),
        BigInt(v.poolNo),
        v.feeBps,
      );
      expect(out).toBe(BigInt(v.sharesOut));
    },
  );
});

describe('buyQuote against golden vectors', () => {
  // A mid-sized vector with a real fee, so the swap leg is neither 0 nor the
  // whole amount and the floor differs from the estimate.
  const v = fixture.vectors.find(
    (x) => x.feeBps > 0 && x.feeBps < 10_000 && BigInt(x.sharesOut) > 10_000n && x.prediction === 'Yes',
  )!;

  it('found a usable vector', () => {
    expect(v).toBeDefined();
  });

  it("total = collateral + the vector's swap-leg output; floor is taken on the swap leg only", () => {
    const amount = BigInt(v.amount);
    const swapLeg = BigInt(v.sharesOut);
    const q = buyQuote('Yes', amount, { poolYes: v.poolYes, poolNo: v.poolNo }, v.feeBps);

    expect(q.swapOut).toBe(swapLeg);
    expect(q.sharesOut).toBe(amount + swapLeg);
    // The contract checks `amount_out < min_shares_out` where amount_out is
    // the swap leg, so the floor must be derived from it, never the total.
    const floor = (swapLeg * BigInt(10_000 - SLIPPAGE_TOLERANCE_BPS)) / 10_000n;
    expect(q.minSharesOut).toBe(floor);
    expect(q.minSharesOut).toBeLessThanOrEqual(swapLeg);
    expect(q.minReceived).toBe(amount + floor);
  });

  it.each(fixture.vectors)(
    "floor never exceeds the contract's swap output: $prediction $amount fee=$feeBps",
    (x) => {
      const q = buyQuote(x.prediction as 'Yes' | 'No', BigInt(x.amount), x, x.feeBps);
      expect(q.minSharesOut).toBeLessThanOrEqual(BigInt(x.sharesOut));
      expect(q.sharesOut).toBe(BigInt(x.amount) + BigInt(x.sharesOut));
    },
  );
});
