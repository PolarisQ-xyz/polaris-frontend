import Link from 'next/link';
import { githubUrl } from '@/app/site-config';

const LINK = 'inline-flex min-h-11 items-center hover:text-[var(--ink)]';

export function SiteFooter() {
  return (
    <footer className="mx-auto w-full max-w-3xl px-4 py-8 text-sm text-[var(--muted)]">
      <nav aria-label="Footer" className="flex flex-wrap gap-x-5 border-t border-[var(--line)] pt-4">
        <Link href="/teach" className={LINK}>
          For teachers
        </Link>
        <Link href="/docs" className={LINK}>
          How it works
        </Link>
        <Link href="/terms" className={LINK}>
          Terms
        </Link>
        <Link href="/privacy" className={LINK}>
          Privacy
        </Link>
        <a href={githubUrl} className={LINK}>
          Source code
        </a>
      </nav>
      <p className="mt-2 leading-relaxed">
        Experimental software on the Stellar test network. It can be reset at any time, which erases accounts and balances.
        Nothing here is financial advice.
      </p>
    </footer>
  );
}
