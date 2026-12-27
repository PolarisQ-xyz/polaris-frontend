const STROOPS_PER_XLM = 10_000_000n;

/** Native XLM (and this market's collateral/shares) use 7 decimal places. */
export function stroopsToXlm(stroops: string | bigint, fractionDigits = 2): string {
  const value = typeof stroops === 'string' ? BigInt(stroops) : stroops;
  const whole = value / STROOPS_PER_XLM;
  const frac = value % STROOPS_PER_XLM;
  const fracStr = frac.toString().padStart(7, '0').slice(0, fractionDigits);
  return `${whole.toString()}.${fracStr}`;
}

/** Every significant digit, no trailing zeros. For filling an input the user will submit, where rounding would leave dust behind. */
export function stroopsToXlmExact(stroops: bigint): string {
  const frac = (stroops % STROOPS_PER_XLM).toString().padStart(7, '0').replace(/0+$/, '');
  return `${stroops / STROOPS_PER_XLM}${frac && `.${frac}`}`;
}

export type ParsedAmount = { ok: true; stroops: bigint } | { ok: false; reason: 'empty' | 'invalid'; message: string };

/**
 * Reads an amount a person typed. Strict, because the result is spent:
 * anything that isn't plainly a positive decimal is refused with a reason
 * rather than guessed at.
 */
export function parseXlmAmount(input: string): ParsedAmount {
  const invalid = (message: string): ParsedAmount => ({ ok: false, reason: 'invalid', message });
  let text = input.trim();
  if (text === '') return { ok: false, reason: 'empty', message: 'Enter an amount.' };

  // Phones set to a comma-decimal locale offer no dot on the numeric keypad,
  // so "1,5" has to work. "1,000" could be one or a thousand, so it doesn't.
  if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(text)) return invalid('Leave out the comma, for example 1000 or 1.5.');
  if (/^\d*,\d+$/.test(text)) text = text.replace(',', '.');

  const match = /^(\d*)(?:\.(\d*))?$/.exec(text);
  if (!match || (!match[1] && !match[2])) return invalid('Enter a number, for example 10 or 2.5.');
  const [, whole, frac = ''] = match;
  if (frac.length > 7) return invalid('Use at most 7 decimal places.');
  if (whole.length > 11) return invalid('That amount is too large.');

  const stroops = BigInt(whole || '0') * STROOPS_PER_XLM + BigInt(frac.padEnd(7, '0'));
  if (stroops === 0n) return invalid('Enter an amount above 0.');
  return { ok: true, stroops };
}

/** Throws on anything `parseXlmAmount` refuses. */
export function xlmToStroops(xlm: string): bigint {
  const parsed = parseXlmAmount(xlm);
  if (!parsed.ok) throw new RangeError(parsed.message);
  return parsed.stroops;
}

export function centsToUsd(cents: string | bigint): string {
  const value = typeof cents === 'string' ? BigInt(cents) : cents;
  const whole = value / 100n;
  const frac = (value % 100n).toString().padStart(2, '0');
  return `$${whole.toString()}.${frac}`;
}

export function formatCountdown(expiryUnixSecs: number, nowMs = Date.now()): string {
  const diff = expiryUnixSecs * 1000 - nowMs;
  if (diff <= 0) return 'expired';
  const mins = Math.floor(diff / 60_000);
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);
  if (days > 0) return `${days}d ${hours % 24}h`;
  if (hours > 0) return `${hours}h ${mins % 60}m`;
  return mins > 0 ? `${mins}m` : 'under a minute';
}

/** `created_at`-style unix-ms timestamps (as stored by the admin-activity tables) into a locale-formatted date/time — admin dashboard only, no formatting need for this anywhere else yet. */
export function formatDateTime(unixMs: number): string {
  return new Date(unixMs).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function shortAddress(address: string): string {
  if (address.length <= 12) return address;
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

const STATUS_LABELS: Record<string, string> = {
  watching: 'Open',
  pending: 'Settling',
  settling: 'Settling',
  cancelling: 'Cancelling',
  settled: 'Settled',
  cancelled: 'Cancelled',
  // Perpetual-only status (`WatchedPerpetualStatus`) — `watching` is
  // shared with classic markets above, so only this one needs adding.
  terminated: 'Terminated',
};

/** Backend/on-chain status strings are internal names (e.g. "watching") — this is what a customer should read instead. */
export function statusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status;
}

/** While a tracked market is still open or mid-settlement, worth polling frequently so a resolution is caught within seconds instead of on next page load — see `components/result-reveal.tsx`. Once genuinely terminal (settled/cancelled), nothing about it changes again, so polling stops. */
export function isPollableStatus(status: string | undefined): boolean {
  return status === 'watching' || status === 'pending';
}

/** Short-interval polling isn't real push (no websocket/SSE exists) — frequent enough to feel near-instant around an expiry without hammering the backend indefinitely. */
export const RESOLUTION_POLL_MS = 8_000;
