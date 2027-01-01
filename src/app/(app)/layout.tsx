'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useWallet } from '@/lib/wallet-provider';
import { AccountMenu } from '@/components/auth-controls';
import { Logo } from '@/components/logo';
import { NotFramed } from '@/components/not-framed';
import { SiteFooter } from '@/components/site-footer';
import { TestnetNotice } from '@/components/testnet-notice';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <NotFramed>
      <AppFrame>{children}</AppFrame>
    </NotFramed>
  );
}

function AppFrame({ children }: { children: React.ReactNode }) {
  const { error } = useWallet();
  const onForecasts = usePathname() === '/forecasts';

  return (
    <div className="flex min-h-screen flex-col">
      <TestnetNotice />
      <header className="sticky top-0 z-10 border-b border-[var(--line)] bg-[var(--bg)]">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-x-3 px-4 py-1.5">
          <Link href="/trade" className="inline-flex min-h-11 items-center">
            <Logo />
          </Link>
          <div className="flex flex-wrap items-center gap-x-4">
            <Link
              href="/forecasts"
              aria-current={onForecasts ? 'page' : undefined}
              className="inline-flex min-h-11 items-center whitespace-nowrap font-semibold text-[var(--muted)] hover:text-[var(--ink)] aria-[current]:text-[var(--ink)]"
            >
              My forecasts
            </Link>
            <AccountMenu />
          </div>
        </div>
        {error && (
          <div role="alert" className="mx-auto max-w-3xl px-4 pb-2 text-sm text-[var(--no)]">
            {error}
          </div>
        )}
      </header>
      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-5 sm:py-10">{children}</main>
      <SiteFooter />
    </div>
  );
}
