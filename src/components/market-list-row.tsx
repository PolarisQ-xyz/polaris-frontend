'use client';

import { cn } from '@/lib/cn';

/**
 * Formats a bps change into a signed percentage string. Sub-1% moves (the
 * common case on a 1h lookback) keep one decimal place so a real 40 bps
 * move reads as "+0.4%" instead of collapsing to "+0%"; at/above 1% we
 * round to a whole percent to keep the column compact.
 */
export function formatBpsChange(yesBpsChange: number): string {
  const pct = yesBpsChange / 100;
  const sign = pct > 0 ? '+' : '';
  if (Math.abs(pct) < 1) {
    return `${sign}${pct.toFixed(1)}%`;
  }
  return `${sign}${Math.round(pct)}%`;
}

/**
 * `null` (never `0`) means "no history to compare against yet" — a market
 * younger than the backend's snapshot window, or the snapshot service
 * hasn't run long enough since a fresh deploy. Rendered as a plain dash,
 * not a fabricated "+0%", so it reads as "not enough data" rather than
 * "hasn't moved" — see `polaris-oracle`'s `GET /markets/:id/price` doc
 * comment for why that distinction is made server-side too.
 */
export function ChgCell({ yesBpsChange }: { yesBpsChange: number | null | undefined }) {
  if (yesBpsChange === null || yesBpsChange === undefined) {
    return <span className="text-[var(--faint)]">—</span>;
  }
  const color = yesBpsChange > 0 ? 'var(--yes)' : yesBpsChange < 0 ? 'var(--no)' : 'var(--muted)';
  return <span style={{ color }}>{formatBpsChange(yesBpsChange)}</span>;
}

/**
 * The watchlist toggle at the start of each `/markets` row. It is a sibling
 * of the row's `<Link>`, never inside it, so a tap here can't navigate.
 * The tappable box is 44×44px (`h-11 w-11`), the WCAG 2.5.8 touch-target
 * guidance and the same height as `button-variants.ts`'s `touch` size,
 * because it sits right beside a full-row link (#329). The glyph itself is
 * unchanged; only the hit area grew.
 */
export function StarButton({
  watched,
  onToggle,
  label,
}: {
  watched: boolean;
  onToggle: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={watched}
      aria-label={watched ? `Remove ${label} from watchlist` : `Add ${label} to watchlist`}
      className={cn(
        'flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-lg leading-none transition-colors hover:bg-[var(--surface-2)]',
        watched ? 'text-[var(--warn)]' : 'text-[var(--faint)]',
      )}
    >
      {watched ? '★' : '☆'}
    </button>
  );
}
