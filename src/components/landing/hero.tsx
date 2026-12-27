import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button-variants';
import { cn } from '@/lib/cn';
import { HeroMarketCard } from './hero-market-card';

export function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-32 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full opacity-40 blur-3xl"
        style={{ background: 'radial-gradient(closest-side, #5b4fe055, transparent)' }}
      />

      <div className="relative mx-auto grid max-w-6xl gap-12 px-5 pb-20 pt-12 sm:px-8 sm:pt-24 lg:grid-cols-2 lg:items-center lg:pb-28 lg:pt-32">
        <div>
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 py-1 text-xs font-semibold uppercase tracking-wide text-[var(--accent-ink)]">
            Public beta · Stellar testnet
          </p>

          <h1 className="text-balance text-[clamp(2.25rem,5.5vw,3.75rem)] font-extrabold leading-[1.05] tracking-tight text-[var(--ink)]">
            Predict XLM&rsquo;s price.
            <br />
            With free test money.
          </h1>

          <p className="mt-6 max-w-xl text-pretty text-lg leading-relaxed text-[var(--ink-soft)]">
            Will XLM be at or above a set price when the market closes? Buy YES or NO, watch the odds
            move, and sell early if you change your mind.
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-4">
            <Link
              href="/trade?new=1"
              className={cn(buttonVariants({ variant: 'primary', size: 'lg' }), 'shadow-lg shadow-[#5b4fe033]')}
            >
              Start with test XLM
            </Link>
            <a href="#how-it-works" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }))}>
              See how it works
            </a>
          </div>

          <p className="mt-5 text-sm text-[var(--faint)]">
            Nothing to install. New wallets get test XLM automatically.
          </p>
        </div>

        <HeroMarketCard />
      </div>
    </section>
  );
}
