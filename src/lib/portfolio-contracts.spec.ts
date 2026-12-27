// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { loadRememberedContracts, mergeContracts, rememberContract, settleWithLimit } from './portfolio-contracts';

const market = (contractId: string) => ({ contractId, contractKind: 'market' as const });

describe('mergeContracts', () => {
  it('keeps the first of each, per kind', () => {
    const perp = { contractId: 'A', contractKind: 'perpetual' as const };
    expect(mergeContracts([market('A')], [market('B'), market('A'), perp])).toEqual([market('A'), market('B'), perp]);
  });
});

describe('remembered contracts', () => {
  it('are per wallet and survive junk', () => {
    rememberContract('W1', market('A'));
    rememberContract('W1', market('A'));
    expect(loadRememberedContracts('W1')).toEqual([market('A')]);
    expect(loadRememberedContracts('W2')).toEqual([]);
    window.localStorage.setItem('polaris.contracts.W2', '{"x":1}');
    expect(loadRememberedContracts('W2')).toEqual([]);
    window.localStorage.setItem('polaris.contracts.W2', '[null, 3, {"contractId":"B","contractKind":"market"}]');
    expect(loadRememberedContracts('W2')).toEqual([market('B')]);
  });
});

describe('settleWithLimit', () => {
  it('keeps order, survives failures and never exceeds the limit', async () => {
    let running = 0;
    let peak = 0;
    const results = await settleWithLimit([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
      peak = Math.max(peak, ++running);
      await new Promise((r) => setTimeout(r, 1));
      running--;
      if (n === 4) throw new Error('no');
      return n * 10;
    });
    expect(peak).toBe(3);
    expect(results.map((r) => (r.status === 'fulfilled' ? r.value : null))).toEqual([10, 20, 30, null, 50, 60, 70]);
  });
});
