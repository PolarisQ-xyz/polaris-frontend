'use client';

import { use } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { api, errorStatus } from '@/lib/api';
import { messageFromApiError } from '@/lib/user-messages';
import { Card, CardBody } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ErrorState, Loading, Skeleton } from '@/components/ui/feedback';
import { OddsBar } from '@/components/odds-bar';
import { EmbedCodeButton } from '@/components/embed-code-button';
import { TradeCard } from '@/components/trade-card';
import { isTradable } from '@/lib/rank-markets';
import { useNow } from '@/lib/use-now';
import { centsToUsd, formatCountdown, statusLabel, stroopsToXlm, isPollableStatus, RESOLUTION_POLL_MS } from '@/lib/format';

export default function MarketDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  // Carried by ResultReveal's "Next round is live" link when this market is
  // a resolved predecessor's auto-rolled successor — see TradeCard's
  // `rolloverFromMarketId` doc comment.
  const now = useNow();
  const rolloverFrom = useSearchParams().get('rolloverFrom') ?? undefined;

  const { data: market, error, isFetching, refetch } = useQuery({
    queryKey: ['market', id],
    queryFn: () => api.getMarket(id),
    refetchInterval: (query) => (isPollableStatus(query.state.data?.status) ? RESOLUTION_POLL_MS : false),
  });
  const { data: price } = useQuery({
    queryKey: ['price', id],
    queryFn: () => api.getPrice(id),
    refetchInterval: 15_000,
    enabled: !!market && isTradable(market, now),
  });
  const { data: state } = useQuery({
    queryKey: ['state', id],
    queryFn: () => api.getMarketState(id),
    refetchInterval: isPollableStatus(market?.status) ? RESOLUTION_POLL_MS : false,
  });
  const { data: fee } = useQuery({
    queryKey: ['fee', id],
    queryFn: () => api.getFee(id),
    enabled: !!market && isTradable(market, now),
    refetchInterval: 15_000,
  });

  if (!market) {
    if (error) {
      // 400 is the backend refusing something that isn't a contract id at all.
      const missing = [400, 404].includes(errorStatus(error) ?? 0);
      return (
        <ErrorState
          title={missing ? "We couldn't find that market" : "Couldn't load this market"}
          detail={missing ? 'Check the link, or pick another market.' : messageFromApiError(error)}
          onRetry={() => void refetch()}
          retrying={isFetching}
        />
      );
    }
    return (
      <Loading label="Loading market" className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Skeleton className="h-40 lg:col-span-2" />
        <Skeleton className="h-64" />
      </Loading>
    );
  }

  const isOpen = isTradable(market, now);

  // Past expiry the backend still says "watching" until the result lands.
  const status = !isOpen && market.status === 'watching' ? 'Settling' : statusLabel(market.status);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:grid-rows-[auto_1fr]">
      <div className="lg:col-span-2">
        <div className="mb-4 flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">XLM/USD</span>
          <Badge>{status}</Badge>
        </div>
        <h1 className="mb-3 text-2xl font-bold">
          Will XLM be at or above {centsToUsd(market.strikePriceCents)} when this closes?
        </h1>

        {price && (
          <Card>
            <CardBody>
              <OddsBar yesBps={price.yesBps} noBps={price.noBps} />
            </CardBody>
          </Card>
        )}
      </div>

      {/* Second in the source so phones show it right after the question and odds, ahead of the details. */}
      <div className="lg:col-start-3 lg:row-span-2 lg:row-start-1">
        <TradeCard marketId={id} rolloverFromMarketId={rolloverFrom} />
      </div>

      <div className="space-y-6 lg:col-span-2">
        <Card>
          <CardBody className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
            <div>
              <div className="text-[var(--muted)]">Strike</div>
              <div className="font-semibold">{centsToUsd(market.strikePriceCents)}</div>
            </div>
            <div>
              <div className="text-[var(--muted)]">{isOpen ? 'Closes in' : 'Status'}</div>
              <div className="font-semibold">{isOpen ? formatCountdown(market.expiry, now) : status}</div>
            </div>
            {state && (
              <>
                <div>
                  <div className="text-[var(--muted)]">Pool (YES/NO)</div>
                  <div className="font-semibold">
                    {stroopsToXlm(state.poolYes)} / {stroopsToXlm(state.poolNo)}
                  </div>
                </div>
                {isOpen && (
                  <div>
                    <div className="text-[var(--muted)]">Fee now</div>
                    <div className="font-semibold">{fee ? `${(fee.feeBps / 100).toFixed(2)}%` : '…'}</div>
                    <div className="text-xs text-[var(--muted)]">
                      {(state.baseFeeBps / 100).toFixed(2)}% → {(state.minFeeBps / 100).toFixed(2)}% as volume grows
                    </div>
                  </div>
                )}
              </>
            )}
          </CardBody>
        </Card>
        <EmbedCodeButton contractId={id} />
      </div>
    </div>
  );
}
