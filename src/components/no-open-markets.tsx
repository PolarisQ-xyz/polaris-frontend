'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { buttonVariants } from '@/components/ui/button-variants';
import { EmptyState } from '@/components/ui/feedback';
import { api } from '@/lib/api';

/** What to do when nothing is open: the always-open perpetual if there is one, and past results. */
export function NoOpenMarkets({ headingLevel }: { headingLevel?: 'h1' }) {
  const { data: perpetuals } = useQuery({ queryKey: ['perpetuals'], queryFn: api.listPerpetuals });
  const perpetual = perpetuals?.find((p) => p.status === 'watching');

  return (
    <div>
      {headingLevel === 'h1' && <h1 className="sr-only">Trade</h1>}
      <EmptyState title="No markets are open right now">
        <p>The next one will show up here as soon as it opens.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          {perpetual && (
            <Link href={`/perpetual/${perpetual.contractId}`} className={buttonVariants()}>
              Trade the XLM perpetual
            </Link>
          )}
          {headingLevel === 'h1' && (
            <Link href="/markets" className={buttonVariants({ variant: 'outline' })}>
              See past markets
            </Link>
          )}
        </div>
      </EmptyState>
    </div>
  );
}
