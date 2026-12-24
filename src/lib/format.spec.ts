import { describe, it, expect } from 'vitest';
import {
  stroopsToXlm,
  formatXlm,
  xlmToStroops,
  centsToUsd,
  formatUsd,
  formatStroops,
  formatCountdown,
  formatDateTime,
  shortAddress,
  statusLabel,
  isPollableStatus,
  marketQuestion,
} from './format';

describe('marketQuestion', () => {
  it('formats the strike as the market heading', () => {
    expect(marketQuestion({ strikePriceCents: '150' })).toBe('Will XLM be ≥ $1.50 by expiry?');
  });
});

describe('stroopsToXlm', () => {
  it('formats zero, whole and fractional amounts', () => {
    expect(stroopsToXlm(0n)).toBe('0.00');
    expect(stroopsToXlm('10000000')).toBe('1.00');
    expect(stroopsToXlm('12345678')).toBe('1.23');
  });

  it('pads small fractions', () => {
    expect(stroopsToXlm(1n)).toBe('0.00');
  });

  it('respects fractionDigits', () => {
    expect(stroopsToXlm(12_345_678n, 4)).toBe('1.2345');
    expect(stroopsToXlm(-12_345_678n, 4)).toBe('-1.2345');
  });

  it('supports negative amounts', () => {
    expect(stroopsToXlm(-10_000_000n)).toBe('-1.00');
    expect(stroopsToXlm(-12_345_678n)).toBe('-1.23');
  });

  it('prints a tiny negative that rounds to zero as 0.00', () => {
    expect(stroopsToXlm(-1n)).toBe('0.00');
  });

  it('does not group thousands (round-trip safe)', () => {
    expect(stroopsToXlm('12345675000000')).toBe('1234567.50');
  });
});

describe('formatXlm', () => {
  it('groups thousands in the integer part', () => {
    expect(formatXlm('12345675000000')).toBe('1,234,567.50 XLM');
  });

  it('keeps fractional digits', () => {
    expect(formatXlm('10000000')).toBe('1.00 XLM');
    expect(formatXlm('12345678')).toBe('1.23 XLM');
  });

  it('supports negative amounts', () => {
    expect(formatXlm(-12_345_678n)).toBe('-1.23 XLM');
    expect(formatXlm(-12345675000000n)).toBe('-1,234,567.50 XLM');
  });
});

describe('xlmToStroops', () => {
  it('parses valid amounts', () => {
    expect(xlmToStroops('10')).toBe(100_000_000n);
    expect(xlmToStroops('10.5')).toBe(105_000_000n);
    expect(xlmToStroops('.5')).toBe(5_000_000n);
  });

  it('rejects malformed input', () => {
    expect(() => xlmToStroops('1,000')).toThrow('Enter a valid amount');
    expect(() => xlmToStroops('abc')).toThrow('Enter a valid amount');
  });

  it('rejects more than 7 decimal places', () => {
    expect(() => xlmToStroops('1.12345678')).toThrow('at most 7 decimal places');
  });
});

describe('centsToUsd', () => {
  it('formats cents as dollars', () => {
    expect(centsToUsd(1234)).toBe('$12.34');
    expect(centsToUsd('1234')).toBe('$12.34');
    expect(centsToUsd(5)).toBe('$0.05');
    expect(centsToUsd(0n)).toBe('$0.00');
  });

  it('formats negative amounts with a leading sign', () => {
    expect(centsToUsd(-150n)).toBe('-$1.50');
    expect(centsToUsd(-5n)).toBe('-$0.05');
  });
});

describe('formatUsd', () => {
  it('groups thousands in the integer part', () => {
    expect(formatUsd(123450)).toBe('$1,234.50');
    expect(formatUsd(-123450)).toBe('-$1,234.50');
  });
});

describe('formatStroops', () => {
  it('formats stroops, xlm and usd', () => {
    expect(formatStroops('12345678', 'stroops')).toBe('12,345,678 stroops');
    expect(formatStroops('12345678', 'xlm')).toBe('1.23 XLM');
    expect(formatStroops('10000000', 'usd', 50)).toBe('≈ $0.50');
  });

  it('groups large xlm amounts', () => {
    expect(formatStroops('12345675000000', 'xlm')).toBe('1,234,567.50 XLM');
  });

  it('falls back to XLM when no usd rate is available', () => {
    expect(formatStroops('10000000', 'usd', null)).toBe('1.00 XLM');
  });
});

describe('formatCountdown', () => {
  it('returns expired for zero or negative remaining time', () => {
    expect(formatCountdown(0)).toBe('expired');
    expect(formatCountdown(-1)).toBe('expired');
    expect(formatCountdown(-60_000)).toBe('expired');
  });

  it('renders seconds for the final sub-minute', () => {
    expect(formatCountdown(1_000)).toBe('1s');
    expect(formatCountdown(42_000)).toBe('42s');
    expect(formatCountdown(59_000)).toBe('59s');
  });

  it('renders minutes for durations of 60s or more', () => {
    expect(formatCountdown(60_000)).toBe('1m');
    expect(formatCountdown(90_000)).toBe('1m');
    expect(formatCountdown(59 * 60_000)).toBe('59m');
  });

  it('renders hours and minutes for durations of an hour or more', () => {
    expect(formatCountdown(60 * 60_000)).toBe('1h 0m');
    expect(formatCountdown(90 * 60_000)).toBe('1h 30m');
  });

  it('renders days and hours', () => {
    expect(formatCountdown(24 * 60 * 60_000)).toBe('1d 0h');
  });
});

describe('formatDateTime', () => {
  it('formats a unix-ms timestamp', () => {
    expect(formatDateTime(0)).toBeTypeOf('string');
  });
});

describe('shortAddress', () => {
  it('truncates long addresses', () => {
    expect(shortAddress('GABCDEFGHIJKLMNOPQRSTUVWXYZ')).toBe('GABCDE…WXYZ');
  });

  it('leaves short addresses untouched', () => {
    expect(shortAddress('GABC')).toBe('GABC');
  });
});

describe('statusLabel', () => {
  it('maps known statuses and passes through unknown ones', () => {
    expect(statusLabel('watching')).toBe('Open');
    expect(statusLabel('settled')).toBe('Settled');
    expect(statusLabel('mystery')).toBe('mystery');
  });
});

describe('isPollableStatus', () => {
  it('polls only open or pending markets', () => {
    expect(isPollableStatus('watching')).toBe(true);
    expect(isPollableStatus('pending')).toBe(true);
    expect(isPollableStatus('settled')).toBe(false);
    expect(isPollableStatus(undefined)).toBe(false);
  });
});
