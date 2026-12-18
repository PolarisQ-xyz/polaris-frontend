const STROOPS_PER_XLM = 10_000_000n;
const XLM_DECIMALS = 7;
const XLM_DISPLAY_DECIMALS = 2;

const groupingFormatter = new Intl.NumberFormat(undefined, { useGrouping: true });

function groupInteger(whole: bigint): string {
  return groupingFormatter.format(whole);
}

/**
 * Convert stroops to an XLM string with exact fractional digits (no grouping).
 * Intended for input round-trips; use `formatXlm` for display.
 */
export function stroopsToXlm(stroops: bigint | string): string {
  const value = typeof stroops === 'string' ? BigInt(stroops) : stroops;
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const whole = abs / STROOPS_PER_XLM;
  const frac = abs % STROOPS_PER_XLM;
  const fracStr = frac.toString().padStart(XLM_DECIMALS, '0').slice(0, XLM_DISPLAY_DECIMALS);
  return `${negative ? '-' : ''}${whole.toString()}.${fracStr}`;
}

/**
 * Format stroops as a display-ready XLM amount with thousands separators
 * and two fractional digits, e.g. `1,234,567.50 XLM`.
 */
export function formatXlm(stroops: bigint | string): string {
  const value = typeof stroops === 'string' ? BigInt(stroops) : stroops;
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const whole = abs / STROOPS_PER_XLM;
  const frac = abs % STROOPS_PER_XLM;
  const fracStr = frac.toString().padStart(XLM_DECIMALS, '0').slice(0, XLM_DISPLAY_DECIMALS);
  return `${negative ? '-' : ''}${groupInteger(whole)}.${fracStr} XLM`;
}

/**
 * Parse an XLM amount string into stroops. Rejects grouping separators and
 * more than 7 decimal places.
 */
export function xlmToStroops(input: string): bigint {
  const trimmed = input.trim();
  if (!/^\d*(\.\d*)?$/.test(trimmed) || trimmed === '' || trimmed === '.') {
    throw new Error('Enter a valid amount');
  }
  const [wholePart = '0', fracPart = ''] = trimmed.split('.');
  if (fracPart.length > XLM_DECIMALS) {
    throw new Error('Amount can have at most 7 decimal places');
  }
  const whole = wholePart === '' ? 0n : BigInt(wholePart);
  const frac = fracPart === '' ? 0n : BigInt(fracPart.padEnd(XLM_DECIMALS, '0'));
  return whole * STROOPS_PER_XLM + frac;
}

/**
 * Convert cents to a USD string with exact fractional digits (no grouping).
 * Intended for input round-trips; use `formatUsd` for display.
 */
export function centsToUsd(cents: bigint | number): string {
  const value = typeof cents === 'bigint' ? cents : BigInt(Math.trunc(cents));
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const whole = abs / 100n;
  const frac = abs % 100n;
  return `${negative ? '-' : ''}$${whole.toString()}.${frac.toString().padStart(2, '0')}`;
}

/**
 * Format cents as a display-ready USD amount with thousands separators,
 * e.g. `$1,234.50`.
 */
export function formatUsd(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(Math.trunc(cents));
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  return `${negative ? '-' : ''}$${groupInteger(BigInt(whole))}.${frac.toString().padStart(2, '0')}`;
}

export type StroopsFormatMode = 'stroops' | 'xlm' | 'usd';

/**
 * Format a stroops amount for display in the requested mode.
 */
export function formatStroops(
  stroops: bigint | string,
  mode: StroopsFormatMode,
  usdRate?: number | null,
): string {
  const value = typeof stroops === 'string' ? BigInt(stroops) : stroops;
  if (mode === 'stroops') {
    return `${groupInteger(value)} stroops`;
  }
  if (mode === 'xlm') {
    return formatXlm(value);
  }
  if (usdRate == null) {
    return formatXlm(value);
  }
  const xlm = Number(value) / Number(STROOPS_PER_XLM);
  const cents = Math.round(xlm * usdRate * 100);
  return `≈ ${formatUsd(cents)}`;
}

export function formatCountdown(expiresAtSecs: number): string {
  const nowSecs = Math.floor(Date.now() / 1000);
  const remaining = expiresAtSecs - nowSecs;
  if (remaining <= 0) return 'expired';
  if (remaining < 60) return `${remaining}s`;
  const minutes = Math.floor(remaining / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h`;
}

export function formatDateTime(ms: number): string {
  return new Date(ms).toLocaleString();
}

export function shortAddress(address: string): string {
  if (address.length <= 8) return address;
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

const STATUS_LABELS: Record<string, string> = {
  watching: 'Open',
  pending: 'Pending',
  settled: 'Settled',
};

export function statusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status;
}

export function isPollableStatus(status: string | undefined): boolean {
  return status === 'watching' || status === 'pending';
}
