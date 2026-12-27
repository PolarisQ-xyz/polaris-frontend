import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button-variants';
import { cn } from '@/lib/cn';
import { Reveal } from './reveal';

export function FinalCta() {
  return (
    <section className="mx-auto max-w-4xl px-5 py-24 text-center sm:px-8">
      <Reveal>
        <h2 className="text-balance text-3xl font-bold tracking-tight sm:text-4xl">
          Try it with money that isn’t real
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-lg text-[var(--ink-soft)]">
          It’s free, and there is nothing to install.
        </p>
        <div className="mt-8">
          <Link href="/trade?new=1" className={cn(buttonVariants({ variant: 'primary', size: 'lg' }))}>
            Start with test XLM
          </Link>
        </div>
      </Reveal>
    </section>
  );
}
