/**
 * Single source of truth for the `<iframe>` embed snippet shown to builders.
 * Used by both `EmbedCodeButton` (per-market, real contract id) and
 * `ForBuilders` (landing page, `<market-id>` placeholder) so they can't drift.
 * See docs/EMBEDDING.md for the attribute rationale.
 */
export function buildEmbedSnippet({ origin, contractId }: { origin: string; contractId: string }): string {
  return `<iframe
  id="polaris-${contractId}"
  src="${origin}/embed/${contractId}"
  width="360" height="420"
  style="border:0;border-radius:16px;overflow:hidden"
  title="Polaris market"
  sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms"
  referrerpolicy="strict-origin-when-cross-origin"
  loading="lazy"
></iframe>
<script>
  window.addEventListener('message', function (e) {
    if (e.origin !== '${origin}' || !e.data || e.data.type !== 'polaris:resize') return;
    var f = document.getElementById('polaris-${contractId}');
    if (f && typeof e.data.height === 'number') f.style.height = e.data.height + 'px';
  });
</script>`;
}
