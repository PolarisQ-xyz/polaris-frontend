'use client';

import Link from 'next/link';
import { useWallet } from '@/lib/wallet-provider';
import { usePortfolio } from '@/lib/use-portfolio';
import { AuthControls } from '@/components/auth-controls';
import { NotFramed } from '@/components/not-framed';
import { TestnetNotice } from '@/components/testnet-notice';
import { stroopsToXlm } from '@/lib/format';

const NAV_LINK = 'inline-flex min-h-11 items-center hover:text-[var(--ink)]';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <NotFramed>
      <AppFrame>{children}</AppFrame>
    </NotFramed>
  );
}

function AppFrame({ children }: { children: React.ReactNode }) {
  const { wallet, error } = useWallet();
  const portfolio = usePortfolio({ checkEverything: false });

  return (
    <div className="min-h-screen">
      <TestnetNotice />
      <header className="sticky top-0 z-10 border-b border-[var(--line)] bg-[var(--bg)]/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-y-1 px-4 py-2 sm:py-3">
          <Link href="/trade" className="flex min-h-11 items-center gap-2 text-lg font-bold">
            <span
              className="flex h-7 w-7 items-center justify-center rounded-lg text-white text-sm"
              style={{ background: 'linear-gradient(135deg, #5b4fe0, #8b7bff)' }}
            >
              ◈
            </span>
            Polaris
          </Link>
          <nav className="order-3 flex w-full basis-full items-center justify-center gap-4 text-sm text-[var(--ink-soft)] sm:order-none sm:w-auto sm:basis-auto sm:justify-start">
            <Link href="/trade" className={NAV_LINK}>
              Markets
            </Link>
            <Link href="/perpetuals" className={NAV_LINK}>
              Perpetuals
            </Link>
            <Link href="/bets" className={NAV_LINK}>
              Portfolio
            </Link>
            <Link href="/docs" className={NAV_LINK}>
              Docs
            </Link>
          </nav>
          <div className="flex items-center gap-2">
            {wallet && portfolio.total > 0n && (
              <Link
                href="/bets"
                className="hidden whitespace-nowrap rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-xs font-semibold hover:opacity-80 sm:block"
              >
                {stroopsToXlm(portfolio.total)} XLM in play
              </Link>
            )}
            <AuthControls />
          </div>
        </div>
        {error && (
          <div role="alert" className="mx-auto max-w-5xl px-4 pb-2 text-sm text-[var(--no)]">
            {error}
          </div>
        )}
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6 sm:py-8">{children}</main>
    </div>
  );
}
