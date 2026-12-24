import { describe, expect, it } from 'vitest';
import { parseHermesPrice } from './api';
import { isValidRolloverPredecessor } from './rollover';

const hermes = (price: unknown, expo: unknown, publish_time: unknown = 1_700_000_000) => ({
  binary: { encoding: 'hex', data: [] },
  parsed: [{ id: 'feed', price: { price, conf: '1', expo, publish_time } }],
});

describe('parseHermesPrice (#259)', () => {
  it('applies a negative expo: 25000000e-8 USD = 25 cents', () => {
    expect(parseHermesPrice(hermes('25000000', -8))).toEqual({ priceCents: 25, publishTime: 1_700_000_000 });
  });

  it('keeps sub-cent precision', () => {
    expect(parseHermesPrice(hermes('2512345', -8)).priceCents).toBeCloseTo(2.512345, 6);
  });

  it('handles a zero or positive expo', () => {
    expect(parseHermesPrice(hermes(3, 0)).priceCents).toBe(300);
    expect(parseHermesPrice(hermes('2', 1)).priceCents).toBe(2000);
  });

  it.each([
    ['no parsed array', { priceCents: 25 }],
    ['empty parsed', { parsed: [] }],
    ['non-numeric price', hermes('abc', -8)],
    ['zero price', hermes('0', -8)],
    ['fractional expo', hermes('25000000', -8.5)],
    ['missing publish_time', hermes('25000000', -8, undefined)],
    ['null body', null],
  ])('rejects %s', (_why, body) => {
    expect(() => parseHermesPrice(body)).toThrow(/unexpected Hermes response/);
  });
});

describe('isValidRolloverPredecessor (#248)', () => {
  const market = { contractId: 'NEW', feedId: 1, createdAt: 2_000 };
  const ok = { contractId: 'OLD', feedId: 1, status: 'settled', createdAt: 1_000 } as const;

  it('accepts a settled or cancelled, older market on the same feed', () => {
    expect(isValidRolloverPredecessor(ok, market)).toBe(true);
    expect(isValidRolloverPredecessor({ ...ok, status: 'cancelled' }, market)).toBe(true);
  });

  it.each([
    ['same contract', { ...ok, contractId: 'NEW' }],
    ['other feed', { ...ok, feedId: 2 }],
    ['newer', { ...ok, createdAt: 3_000 }],
    ['still watching', { ...ok, status: 'watching' }],
    ['pending', { ...ok, status: 'pending' }],
    ['still settling', { ...ok, status: 'settling' }],
  ])('rejects %s', (_why, candidate) => {
    expect(isValidRolloverPredecessor(candidate as never, market)).toBe(false);
  });
});
