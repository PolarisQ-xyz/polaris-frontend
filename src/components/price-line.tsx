import { distanceFromLine, winningLine, winningSide } from '@/lib/market-line';

/** A move of this size reaches the end of the track. */
const RANGE = 0.1;

/**
 * Where XLM is now against the price that decides the market. Sits right
 * above the two choices, so the marker is over the one that is winning.
 */
export function PriceLine({ strikePriceCents, usd }: { strikePriceCents: string; usd: string }) {
  const line = winningLine(strikePriceCents);
  const distance = distanceFromLine(strikePriceCents, usd);
  const left = 50 + (Math.max(-RANGE, Math.min(RANGE, distance)) / RANGE) * 42;
  const winning = winningSide(strikePriceCents, usd) === 'Yes' ? 'above' : 'below';
  return (
    <figure className="pb-3">
      <figcaption className="sr-only">
        XLM is ${usd} now, {Math.abs(distance * 100).toFixed(1)}% {winning} the {line} line.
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
          style={{ left: `clamp(3rem, ${left}%, calc(100% - 3rem))` }}
        >
          <span className="whitespace-nowrap font-semibold">Now ${usd}</span>
        </div>
        <div
          className="absolute top-[1.9rem] h-3.5 w-3.5 -translate-x-1/2 rounded-full border-[3px] border-[var(--surface)] bg-[var(--accent-ink)] transition-all duration-500 motion-reduce:transition-none"
          style={{ left: `${left}%` }}
        />
      </div>
    </figure>
  );
}
