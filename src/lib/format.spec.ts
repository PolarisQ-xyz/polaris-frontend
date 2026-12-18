import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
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
} from './format';

describe('stroopsToXlm', () => {
  it('formats whole and fractional amounts', () => {
    expect(stroopsToXlm('10000000')).toBe('1.00');
    expect(stroopsToXlm('12345678')).toBe('1.23');
    expect(stroopsToXlm(0n)).toBe('0.00');
  });

  it('supports negative amounts', () => {
    expect(stroopsToXlm(-12_345_678n)).toBe('-1.23');
  });
});

describe('formatXlm', () => {
  it('groups thousands in the integer part', () => {
    expect(formatXlm('12345675000000')).toBe('1,234,567.50 XLM');
  });

  it('keeps exact fractional digits', () => {
    expect(formatXlm('10000000')).toBe('1.00 XLM');
    expect(formatXlm('12345678')).toBe('1.23 XLM');
  });

  it('supports negative amounts', () => {
    expect(formatXlm(-12_345_678n)).toBe('-1.23 XLM');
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
    expect(centsToUsd(5)).toBe('$0.05');
  });

  it('formats zero', () => {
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
  const NOW_MS = 1_700_000_000_000;
  const NOW_SECS = Math.floor(NOW_MS / 1000);

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW_MS);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('formats sub-minute durations', () => {
    expect(formatCountdown(NOW_SECS + 1)).toBe('1s');
    expect(formatCountdown(NOW_SECS + 59)).toBe('59s');
  });

  it('formats minutes', () => {
    expect(formatCountdown(NOW_SECS + 60)).toBe('1m');
    expect(formatCountdown(NOW_SECS + 59 * 60)).toBe('59m');
  });

  it('formats hours and days', () => {
    expect(formatCountdown(NOW_SECS + 60 * 60)).toBe('1h 0m');
    expect(formatCountdown(NOW_SECS + 24 * 60 * 60)).toBe('1d 0h');
  });

  it('returns expired at the exact expiry boundary', () => {
    expect(formatCountdown(NOW_SECS)).toBe('expired');
    expect(formatCountdown(NOW_SECS - 1)).toBe('expired');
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
