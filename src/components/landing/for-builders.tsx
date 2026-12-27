import { siteUrl } from '@/app/site-config';
import { Reveal } from './reveal';

// Line-wrapped so it never needs horizontal scroll to read — a newline
// inside an HTML attribute value is just whitespace to the parser, so this
// is still exactly what you'd paste in, not a display-only simplification.
const SNIPPET = `<iframe
  src="${siteUrl}/embed/<market-id>"
  allow="publickey-credentials-get *;
         publickey-credentials-create *"
  width="360"
  height="420"
></iframe>`;

export function ForBuilders() {
  return (
    <section className="border-y border-[var(--line)] bg-[var(--surface-2)]/40">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-24 sm:px-8 lg:grid-cols-2 lg:items-center">
        <Reveal>
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-[var(--accent-ink)]">
            For builders
          </p>
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Embed a market on your own site
          </h2>
          <p className="mt-4 max-w-md text-lg leading-relaxed text-[var(--ink-soft)]">
            Paste one iframe. The <code className="text-base">allow</code> attribute lets visitors
            use a passkey inside it. Some browsers keep embedded sites separate, so a visitor may
            need to sign in again there. Each market page has its own snippet to copy.
          </p>
        </Reveal>

        <Reveal delayMs={100} className="min-w-0">
          <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] shadow-sm">
            <div className="flex items-center gap-1.5 border-b border-[var(--line)] px-4 py-3">
              <span className="h-2.5 w-2.5 rounded-full bg-[var(--no)]/60" />
              <span className="h-2.5 w-2.5 rounded-full bg-[var(--warn)]/60" />
              <span className="h-2.5 w-2.5 rounded-full bg-[var(--yes)]/60" />
            </div>
            <pre
              tabIndex={0}
              role="region"
              aria-label="Embed code example"
              className="overflow-x-auto p-4 text-sm leading-relaxed"
            >
              <code>{SNIPPET}</code>
            </pre>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
