'use client';

import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardBody } from '@/components/ui/card';
import { Reveal } from './reveal';
import { useFeaturedMarket } from './use-featured-market';

/**
 * Embeds whichever market is open right now, through the same `/embed/[id]`
 * widget other sites use. Markets last about a day, so the id has to come
 * from the API rather than from configuration.
 */
export function TryItLive() {
  const { data: market, isPending, isError } = useFeaturedMarket();

  return (
    <section id="try-it" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-24 sm:px-8">
      <Reveal>
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Try it live</h2>
          <p className="mt-4 text-lg text-[var(--ink-soft)]">
            {market
              ? 'This is a real open market, using test XLM.'
              : 'The market that is open right now shows up here.'}
          </p>
        </div>
      </Reveal>

      <div className="mt-10 flex justify-center">
        {market ? (
          <iframe
            key={market.contractId}
            src={`/embed/${market.contractId}`}
            title="Open Polaris market"
            width={360}
            height={420}
            loading="lazy"
            allow="publickey-credentials-get *; publickey-credentials-create *"
            className="max-w-full rounded-2xl border border-[var(--line)] shadow-lg"
          />
        ) : (
          <Card className="w-full max-w-md text-center">
            <CardBody className="space-y-4 py-10">
              <p role="status" className="text-sm text-[var(--muted)]">
                {isPending
                  ? 'Looking for an open market…'
                  : isError
                    ? 'We can’t reach the market service right now. Try again in a minute.'
                    : 'No market is open right now. You can still look through past ones.'}
              </p>
              <Link href="/markets" className={buttonVariants({ variant: 'primary', size: 'md' })}>
                See all markets
              </Link>
            </CardBody>
          </Card>
        )}
      </div>
    </section>
  );
}
