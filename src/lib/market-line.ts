import type { Side } from './quote';

/**
 * The price that decides a market. The contract rounds the closing price to
 * the nearest cent, halves up, before comparing it, so a market stored as
 * "$0.11" is won from $0.105. Showing $0.11 beside a live price of $0.107
 * would tell people they are losing when they are winning.
 */
export function winningLine(strikePriceCents: string): string {
  const tenths = BigInt(strikePriceCents) * 10n - 5n;
  return `$${tenths / 1000n}.${(tenths % 1000n).toString().padStart(3, '0')}`;
}

/** Finishes the sentence "If XLM is …". */
export function sideText(strikePriceCents: string, side: Side): string {
  const line = winningLine(strikePriceCents);
  return side === 'Yes' ? `${line} or more` : `below ${line}`;
}

/** The side that would win if the market closed at this price. */
export function winningSide(strikePriceCents: string, usd: string): Side {
  return Number(usd) >= Number(winningLine(strikePriceCents).slice(1)) ? 'Yes' : 'No';
}

/** For reading, to a hundredth of a cent. Cut, not rounded, so a price under the line never reads as on it. */
export function showUsd(usd: string): string {
  return usd.replace(/(\.\d{4})\d+$/, '$1');
}

/** How far a price is from the line, as a fraction of it: 0.04 is 4% above. */
export function distanceFromLine(strikePriceCents: string, usd: string): number {
  return Number(usd) / Number(winningLine(strikePriceCents).slice(1)) - 1;
}

/** "9:42 pm", "9:42 pm tomorrow" or "9:42 pm on 3 Jan", in the reader's own time zone. */
export function closingTime(expiryUnixSecs: number, nowMs: number): string {
  const at = new Date(expiryUnixSecs * 1000);
  const time = at
    .toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true })
    // Never broken across two lines.
    .replace(/\s/g, '\u00a0')
    .toLowerCase();
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((midnight(at) - midnight(new Date(nowMs))) / 86_400_000);
  if (days === 0) return time;
  if (days === 1) return `${time} tomorrow`;
  return `${time} on ${at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
}
