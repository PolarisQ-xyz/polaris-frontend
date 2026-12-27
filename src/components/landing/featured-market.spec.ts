import { describe, expect, it, vi } from 'vitest';
import type { WatchedMarket } from '@/lib/api';
import { loadFeaturedMarket, pickOpenMarket } from './featured-market';

const id = (letter: string) => 'C' + letter.repeat(55);
const inOneHour = Math.floor(Date.now() / 1000) + 3600;

function market(overrides: Partial<WatchedMarket>): WatchedMarket {
  return {
    contractId: id('A'),
    strikePriceCents: '11',
    expiry: inOneHour,
    gracePeriodSecs: 3600,
    feedId: 100,
    status: 'watching',
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
  };
}

const price = { yesBps: 6000, noBps: 4000 };

describe('pickOpenMarket', () => {
  it('picks the open market that closes soonest', () => {
    const later = market({ contractId: id('B'), expiry: inOneHour + 60 });
    const settled = market({ contractId: id('D'), expiry: inOneHour - 60, status: 'settled' });
    expect(pickOpenMarket([later, settled, market({})], Date.now())?.contractId).toBe(id('A'));
  });

  it('skips a market that has expired but is still marked as open', () => {
    expect(pickOpenMarket([market({ expiry: inOneHour - 7200 })], Date.now())).toBeNull();
  });

  it('skips ids that are not contract addresses, since the id goes into an iframe URL', () => {
    expect(pickOpenMarket([market({ contractId: '../admin' })], Date.now())).toBeNull();
  });
});

describe('loadFeaturedMarket', () => {
  it('returns the open market with its odds', async () => {
    const result = await loadFeaturedMarket({
      listMarkets: async () => [market({})],
      getPrice: async () => price,
    });
    expect(result).toEqual({
      contractId: id('A'),
      strikePriceCents: '11',
      expiry: inOneHour,
      odds: price,
    });
  });

  it('returns null, without asking for a price, when nothing is open', async () => {
    const getPrice = vi.fn();
    const result = await loadFeaturedMarket({
      listMarkets: async () => [market({ status: 'settled' })],
      getPrice,
    });
    expect(result).toBeNull();
    expect(getPrice).not.toHaveBeenCalled();
  });

  it.each([
    ['fails', async () => Promise.reject(new Error('500'))],
    ['is malformed', async () => ({}) as typeof price],
  ])('keeps the market but drops the odds when the price %s', async (_name, getPrice) => {
    const result = await loadFeaturedMarket({ listMarkets: async () => [market({})], getPrice });
    expect(result?.contractId).toBe(id('A'));
    expect(result?.odds).toBeNull();
  });

  it('rejects when the market list fails or hangs', async () => {
    const getPrice = async () => price;
    await expect(
      loadFeaturedMarket({ listMarkets: () => Promise.reject(new Error('down')), getPrice }),
    ).rejects.toThrow('down');
    await expect(
      loadFeaturedMarket({ listMarkets: () => new Promise(() => {}), getPrice }, 10),
    ).rejects.toThrow('timed out');
  });
});
