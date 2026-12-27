import Link from 'next/link';
import { githubUrl } from '@/app/site-config';

export function LandingFooter() {
  return (
    <footer className="border-t border-[var(--line)]">
      <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
        <div className="flex flex-col gap-8 sm:flex-row sm:justify-between">
          <div className="max-w-sm">
            <Link href="/" className="flex items-center gap-2 text-base font-bold">
              <span
                aria-hidden
                className="flex h-7 w-7 items-center justify-center rounded-lg text-white text-sm"
                style={{ background: 'linear-gradient(135deg, #5b4fe0, #8b7bff)' }}
              >
                ◈
              </span>
              Polaris
            </Link>
            <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">
              Yes-or-no markets on the price of XLM, on the Stellar test network.
            </p>
          </div>

          <nav aria-label="Footer" className="flex gap-10 text-sm">
            <div>
              <h2 className="mb-3 font-semibold text-[var(--ink)]">Product</h2>
              <ul className="space-y-2 text-[var(--muted)]">
                <li>
                  <Link href="/markets" className="transition-colors hover:text-[var(--ink)]">
                    Markets
                  </Link>
                </li>
                <li>
                  <Link href="/docs" className="transition-colors hover:text-[var(--ink)]">
                    Docs
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h2 className="mb-3 font-semibold text-[var(--ink)]">About</h2>
              <ul className="space-y-2 text-[var(--muted)]">
                <li>
                  <Link href="/terms" className="transition-colors hover:text-[var(--ink)]">
                    Terms
                  </Link>
                </li>
                <li>
                  <Link href="/privacy" className="transition-colors hover:text-[var(--ink)]">
                    Privacy
                  </Link>
                </li>
                <li>
                  <a href={githubUrl} className="transition-colors hover:text-[var(--ink)]">
                    Source code
                  </a>
                </li>
              </ul>
            </div>
          </nav>
        </div>

        <p className="mt-10 max-w-3xl border-t border-[var(--line)] pt-6 text-xs leading-relaxed text-[var(--faint)]">
          Polaris is experimental software on the Stellar test network. Test XLM has no real value,
          and the test network can be reset at any time, which erases wallets and balances. Nothing
          here is financial advice.
        </p>

        <p className="mt-6 text-xs text-[var(--faint)]">© {new Date().getFullYear()} Polaris.</p>
      </div>
    </footer>
  );
}
