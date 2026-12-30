import Link from 'next/link';
import { TestnetNotice } from '@/components/testnet-notice';
import { SiteFooter } from '@/components/site-footer';

/** Shared shell for the text pages: docs, terms and privacy. */
export function Article({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <TestnetNotice />
      <main className="mx-auto max-w-3xl px-5 py-12 text-[var(--ink)] sm:px-6">
        <nav aria-label="Primary" className="flex gap-5 text-sm text-[var(--accent-ink)]">
          <Link href="/" className="underline">
            Polaris home
          </Link>
          <Link href="/trade" className="underline">
            Open app
          </Link>
        </nav>
        <h1 className="mb-2 mt-6 text-3xl font-bold">{title}</h1>
        <p className="mb-10 text-[var(--muted)]">{intro}</p>
        <div className="space-y-9">{children}</div>
      </main>
      <SiteFooter />
    </>
  );
}

export function ArticleSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 text-[0.9375rem] leading-relaxed [&_a]:underline [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}
