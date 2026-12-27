import { describe, expect, it } from 'vitest';
import { formatCountdown, parseXlmAmount, stroopsToXlm, stroopsToXlmExact, xlmToStroops } from './format';

describe('parseXlmAmount', () => {
  it.each([
    ['10', 100_000_000n],
    [' 2.5 ', 25_000_000n],
    ['0.0000001', 1n],
    ['.5', 5_000_000n],
    ['5.', 50_000_000n],
    ['007', 70_000_000n],
    ['1,5', 15_000_000n], // comma-decimal phone keypads have no dot
  ])('reads %j', (input, stroops) => {
    expect(parseXlmAmount(input)).toEqual({ ok: true, stroops });
  });

  it.each(['abc', '-5', '+5', '1.2.3', '1e5', '0x10', '1 000', '.', ',', '0', '0.0', '10XLM', 'NaN', 'Infinity', '٣'])(
    'refuses %j',
    (input) => {
      expect(parseXlmAmount(input)).toMatchObject({ ok: false, reason: 'invalid' });
    },
  );

  it('refuses a comma that could be a thousands separator, instead of reading 1,000 as 1', () => {
    expect(parseXlmAmount('1,000')).toMatchObject({ ok: false });
    expect(parseXlmAmount('1,000.50')).toMatchObject({ ok: false });
  });

  it('refuses more precision than a stroop, instead of silently dropping it', () => {
    expect(parseXlmAmount('1.00000001')).toMatchObject({ ok: false });
  });

  it('refuses absurdly large numbers', () => {
    expect(parseXlmAmount('9'.repeat(40))).toMatchObject({ ok: false });
  });

  it('tells empty apart from wrong', () => {
    expect(parseXlmAmount('  ')).toMatchObject({ ok: false, reason: 'empty' });
  });
});

describe('xlmToStroops', () => {
  it('throws on junk rather than returning something spendable', () => {
    expect(() => xlmToStroops('1.2.3')).toThrow(RangeError);
    expect(() => xlmToStroops('')).toThrow(RangeError);
  });
});

describe('stroopsToXlmExact', () => {
  it('survives a round trip, so "Sell max" leaves no dust', () => {
    for (const stroops of [1n, 10_000_000n, 123_456_789n, 190_198_019n]) {
      expect(xlmToStroops(stroopsToXlmExact(stroops))).toBe(stroops);
    }
    expect(stroopsToXlmExact(10_000_000n)).toBe('1');
    expect(stroopsToXlmExact(0n)).toBe('0');
    expect(stroopsToXlm(123_456_789n)).toBe('12.34'); // the display version does round
  });
});

describe('formatCountdown', () => {
  it('never says "0m" for a market that is still open', () => {
    expect(formatCountdown(100, 50_000)).toBe('under a minute');
    expect(formatCountdown(100, 100_000)).toBe('expired');
    expect(formatCountdown(7_300, 0)).toBe('2h 1m');
  });
});
