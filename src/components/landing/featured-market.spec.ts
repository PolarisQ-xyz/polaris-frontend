import { describe, expect, it } from 'vitest';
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

describe('pickOpenMarket', () => {
  it('picks the open market that closes soonest', () => {
    const later = market({ contractId: id('B'), expiry: inOneHour + 60 });
    const settled = market({ contractId: id('D'), expiry: inOneHour - 60, status: 'settled' });
    expect(pickOpenMarket([later, settled, market({})], Date.now())?.contractId).toBe(id('A'));
  });

  it('skips a market that has expired but is still marked as open', () => {
    expect(pickOpenMarket([market({ expiry: inOneHour - 7200 })], Date.now())).toBeNull();
  });

  it('skips ids that are not contract addresses, since the id goes into a link', () => {
    expect(pickOpenMarket([market({ contractId: '../admin' })], Date.now())).toBeNull();
  });
});

describe('loadFeaturedMarket', () => {
  it('returns the open market, or null when nothing is open', async () => {
    expect((await loadFeaturedMarket(async () => [market({})]))?.contractId).toBe(id('A'));
    expect(await loadFeaturedMarket(async () => [market({ status: 'settled' })])).toBeNull();
  });

  it('rejects when the market list fails or hangs', async () => {
    await expect(loadFeaturedMarket(() => Promise.reject(new Error('down')))).rejects.toThrow('down');
    await expect(loadFeaturedMarket(() => new Promise(() => {}), 10)).rejects.toThrow('timed out');
  });
});
