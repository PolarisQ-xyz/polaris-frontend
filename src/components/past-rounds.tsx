'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { api, type WatchedMarket } from '@/lib/api';
import { centsToUsd, RESOLUTION_POLL_MS } from '@/lib/format';
import { closingTime, sideText } from '@/lib/market-line';

const FIRST = 3;
const MORE = 10;

function Round({ market, now }: { market: WatchedMarket; now: number }) {
  const settled = market.status === 'settled';
  const { data } = useQuery({
    queryKey: ['state', market.contractId],
    queryFn: () => api.getMarketState(market.contractId),
    enabled: settled,
    // A result never changes, but an entry cached while the market was open isn't one.
    staleTime: (query) => (query.state.data && query.state.data.status !== 'Open' ? Infinity : 0),
    refetchInterval: (query) => (query.state.data?.status === 'Open' ? RESOLUTION_POLL_MS : false),
  });
  const state = data?.status === 'Open' ? undefined : data;
  const result = market.status === 'cancelled' ? 'Cancelled' : !settled || data?.status === 'Open' ? 'Waiting for the result' : state?.status === 'Cancelled' ? 'Cancelled' : null;
  return (
    <li>
      <Link href={`/market/${market.contractId}`} className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 py-2 hover:underline">
        <span className="text-[var(--muted)]">{closingTime(market.expiry, now)}</span>
        <span className="text-right">
          {result ??
            (state && (
              <>
                <span className="block font-semibold tabular-nums">Closed at {centsToUsd(state.finalPrice)}</span>
                <span className="block text-sm text-[var(--muted)]">
                  <span className="inline-block first-letter:uppercase">
                    {sideText(market.strikePriceCents, state.status === 'ResolvedYes' ? 'Yes' : 'No')}
                  </span>{' '}
                  won
                </span>
              </>
            ))}
        </span>
      </Link>
    </li>
  );
}

/** What happened before, so a visitor can see that rounds end and how. */
export function PastRounds({ rounds, now }: { rounds: WatchedMarket[]; now: number }) {
  const [shown, setShown] = useState(FIRST);
  if (rounds.length === 0) return null;
  return (
    <section aria-labelledby="past" className="mt-10">
      <h2 id="past" className="text-lg font-semibold">
        Past results
      </h2>
      <ul className="mt-2 divide-y divide-[var(--line)] border-y border-[var(--line)]">
        {rounds.slice(0, shown).map((m) => (
          <Round key={m.contractId} market={m} now={now} />
        ))}
      </ul>
      {shown < rounds.length && (
        <Button variant="ghost" className="-ml-5 mt-2" onClick={() => setShown((n) => n + MORE)}>
          Show more
        </Button>
      )}
    </section>
  );
}
