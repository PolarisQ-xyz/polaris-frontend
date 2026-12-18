/**
 * Call-to-action strip shown at the top of a portfolio row once its position
 * can be claimed. Callers decide when it applies (classic markets: any
 * non-`Open` status; perpetuals: `Terminated` with a non-zero redeemable
 * value) — this component only renders the banner.
 */
export function RedeemableBanner() {
  return (
    <div className="flex items-center gap-1.5 rounded-t-[inherit] border-b border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-1.5 text-xs font-medium text-[var(--accent-ink)]">
      <span>Redeemable position — click to claim</span>
      <span aria-hidden="true">→</span>
    </div>
  );
}
