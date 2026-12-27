import { describe, expect, it } from 'vitest';
import { estimateBuyOut, estimateSellOut } from './amm';
import { quoteTrade, type QuoteInput } from './quote';

const XLM = 10_000_000n;
const base: QuoteInput = {
  mode: 'buy',
  side: 'Yes',
  amount: '10',
  poolYes: 200n * XLM,
  poolNo: 200n * XLM,
  feeBps: 100,
  balance: 100n * XLM,
  held: 0n,
};

describe('quoteTrade: buying', () => {
  it('sends a floor on the swapped part only, which is all min_shares_out covers', () => {
    const bonus = estimateBuyOut('Yes', 10n * XLM, base.poolYes, base.poolNo, 100);
    expect(quoteTrade(base)).toMatchObject({
      ok: true,
      receive: 10n * XLM + bonus,
      args: { prediction: 'Yes', collateral_amount: '100000000', min_shares_out: ((bonus * 98n) / 100n).toString() },
    });
  });

  it('refuses more than the balance, and says how to get more', () => {
    expect(quoteTrade({ ...base, balance: 5n * XLM })).toMatchObject({ ok: false, shortOfXlm: true });
    expect(quoteTrade({ ...base, balance: 10n * XLM })).toMatchObject({ ok: true });
  });

  it('does not block when the balance is unknown', () => {
    expect(quoteTrade({ ...base, balance: null })).toMatchObject({ ok: true });
  });

  it('refuses what the contract would reject as too deep for the pool', () => {
    expect(quoteTrade({ ...base, amount: '5000', balance: null })).toMatchObject({ ok: false });
  });

  it('refuses junk without throwing', () => {
    for (const amount of ['1.2.3', '-1', '1e5', '0']) expect(quoteTrade({ ...base, amount })).toMatchObject({ ok: false });
    expect(quoteTrade({ ...base, amount: '' })).toMatchObject({ ok: false, pristine: true });
  });
});

describe('quoteTrade: selling', () => {
  const sell: QuoteInput = { ...base, mode: 'sell', held: 20n * XLM };

  it('sends the contract its own argument names with a real floor', () => {
    const out = estimateSellOut('Yes', 10n * XLM, base.poolYes, base.poolNo, 100);
    expect(quoteTrade(sell)).toMatchObject({
      ok: true,
      receive: out,
      args: { prediction: 'Yes', shares_in: '100000000', min_collateral_out: ((out * 98n) / 100n).toString() },
    });
  });

  it('can sell everything but not one stroop more', () => {
    expect(quoteTrade({ ...sell, amount: '20' })).toMatchObject({ ok: true });
    expect(quoteTrade({ ...sell, amount: '20.0000001' })).toMatchObject({ ok: false });
  });

  it('does not care about the XLM balance', () => {
    expect(quoteTrade({ ...sell, balance: 0n })).toMatchObject({ ok: true });
  });

  it('refuses dust, whose floor would round to 0 and protect nothing', () => {
    expect(quoteTrade({ ...sell, amount: '0.0000002' })).toMatchObject({ ok: false });
  });

  it('refuses a sale the pool is too shallow for', () => {
    expect(quoteTrade({ ...sell, amount: '5000', held: 9999n * XLM })).toMatchObject({ ok: false });
  });
});
