'use client';

import { useEffect, useState } from 'react';
import { buildEmbedSnippet } from '@/lib/embed-snippet';
import { Reveal } from './reveal';

// Before mount there is no window; show a clearly-marked placeholder so the
// server and first client render match. After mount, the real deployment origin
// is filled in so the copied snippet points at the site the visitor is on.
const PLACEHOLDER_ORIGIN = 'https://<polaris-origin>';

export function ForBuilders() {
  const [origin, setOrigin] = useState(PLACEHOLDER_ORIGIN);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const snippet = buildEmbedSnippet({ origin, contractId: '<market-id>' });

  return (
    <section className="border-y border-[var(--line)] bg-[var(--surface-2)]/40">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-24 sm:px-8 lg:grid-cols-2 lg:items-center">
        <Reveal>
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-[var(--accent-ink)]">
            For builders
          </p>
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Embed a market on your own site</h2>
          <p className="mt-4 max-w-md text-lg leading-relaxed text-[var(--ink-soft)]">
            Just an iframe, no special permissions. The same wallet a visitor connects on your site works
            everywhere else Polaris is embedded — it&rsquo;s a portable identity, not a separate login per
            surface.
          </p>
        </Reveal>

        <Reveal delayMs={100}>
          <div className="overflow-x-auto rounded-xl border border-[var(--line)] bg-[var(--surface)] shadow-sm">
            <div className="flex items-center gap-1.5 border-b border-[var(--line)] px-4 py-3">
              <span className="h-2.5 w-2.5 rounded-full bg-[var(--no)]/60" />
              <span className="h-2.5 w-2.5 rounded-full bg-[var(--warn)]/60" />
              <span className="h-2.5 w-2.5 rounded-full bg-[var(--yes)]/60" />
            </div>
            <pre className="p-4 text-sm leading-relaxed">
              <code>{snippet}</code>
            </pre>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
