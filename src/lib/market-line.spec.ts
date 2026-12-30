import { describe, expect, it } from 'vitest';
import { closingTime, distanceFromLine, showUsd, sideText, winningLine, winningSide } from './market-line';

describe('winningLine', () => {
  it('is half a cent under the stored price, because the contract rounds halves up', () => {
    expect(winningLine('11')).toBe('$0.105');
    expect(winningLine('1')).toBe('$0.005');
    expect(winningLine('100')).toBe('$0.995');
    expect(winningLine('6400050')).toBe('$64000.495');
  });

  it('agrees with rounding to the nearest cent on both sides of the line', () => {
    for (const usd of ['0.1000', '0.1049', '0.1050', '0.1093', '0.1149', '0.1150']) {
      const roundedCents = Math.floor(Number(usd) * 100 + 0.5 + 1e-9);
      expect(winningSide('11', usd)).toBe(roundedCents >= 11 ? 'Yes' : 'No');
    }
  });
});

it('words both sides', () => {
  expect(sideText('11', 'Yes')).toBe('$0.105 or more');
  expect(sideText('11', 'No')).toBe('below $0.105');
});

it('measures the distance from the line', () => {
  expect(distanceFromLine('11', '0.1050')).toBeCloseTo(0);
  expect(distanceFromLine('11', '0.1155')).toBeCloseTo(0.1);
});

describe('closingTime', () => {
  const at = (d: number, h: number, m: number) => new Date(2026, 11, d, h, m).getTime();
  it('names the day only when it is not today', () => {
    expect(closingTime(at(29, 21, 42) / 1000, at(29, 20, 0))).toBe('9:42\u00a0pm');
    expect(closingTime(at(30, 0, 5) / 1000, at(29, 23, 59))).toMatch(/^(12|0):05\u00a0am tomorrow$/);
    expect(closingTime(at(31, 9, 0) / 1000, at(29, 20, 0))).toBe('9:00\u00a0am on 31 Dec');
  });
});

it('never shows a price just under the line as if it were on it', () => {
  expect(winningSide('11', '0.1049999999')).toBe('No');
  expect(showUsd('0.1049999999')).toBe('0.1049');
  expect(showUsd('0.105')).toBe('0.105');
  expect(showUsd('0.11')).toBe('0.11');
});
