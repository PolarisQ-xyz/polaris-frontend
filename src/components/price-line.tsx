import { distanceFromLine, showUsd, winningLine, winningSide } from '@/lib/market-line';

/** A move of this size reaches the end of the track. */
const RANGE = 0.1;

/**
 * Where XLM is now against the price that decides the market. Sits right
 * above the two choices, so the marker is over the one that is winning.
 */
export function PriceLine({
  strikePriceCents,
  usd,
  closed = false,
}: {
  strikePriceCents: string;
  usd: string;
  /** `usd` is where it landed, not where it is. */
  closed?: boolean;
}) {
  const line = winningLine(strikePriceCents);
  const distance = distanceFromLine(strikePriceCents, usd);
  const left = 50 + (Math.max(-RANGE, Math.min(RANGE, distance)) / RANGE) * 42;
  const winning = winningSide(strikePriceCents, usd) === 'Yes' ? 'above' : 'below';
  // The track has ends, so the distance is also said in words.
  const percent = `${Math.abs(distance * 100).toFixed(Math.abs(distance) < 0.01 ? 1 : 0)}% ${winning}`;
  return (
    <figure className="@container pb-3">
      <figcaption className="sr-only">
        {closed ? `XLM closed at $${showUsd(usd)}` : `XLM is $${showUsd(usd)} now`}, {percent} the {line} line.
      </figcaption>
      <div aria-hidden className="relative h-[4.25rem] text-sm tabular-nums">
        <div className="absolute inset-x-0 top-9 h-1 rounded-full bg-[var(--line)]" />
        <div
          className="absolute top-9 h-1 rounded-full bg-[var(--accent-ink)] transition-all duration-500 motion-reduce:transition-none"
          style={{ left: `${Math.min(50, left)}%`, width: `${Math.abs(left - 50)}%` }}
        />
        <div className="absolute left-1/2 top-7 h-5 w-0.5 -translate-x-1/2 bg-[var(--ink)]" />
        <div className="absolute left-1/2 top-12 -translate-x-1/2 text-xs text-[var(--muted)]">{line}</div>
        <div
          className="absolute top-0 -translate-x-1/2 transition-all duration-500 motion-reduce:transition-none"
          style={{ left: `clamp(min(5.25rem, 50%), ${left}%, max(50%, 100% - 5.25rem))` }}
        >
          <span className="whitespace-nowrap">
            <span className="font-semibold">
              {closed ? 'Closed' : 'Now'} ${showUsd(usd)}
            </span>
            {!closed && <span className="text-[var(--muted)] @max-[15rem]:hidden">, {percent}</span>}
          </span>
        </div>
        <div
          className="absolute top-[1.9rem] h-3.5 w-3.5 -translate-x-1/2 rounded-full border-[3px] border-[var(--surface)] bg-[var(--accent-ink)] transition-all duration-500 motion-reduce:transition-none"
          style={{ left: `${left}%` }}
        />
      </div>
    </figure>
  );
}
