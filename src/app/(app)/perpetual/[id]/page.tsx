'use client';

import { use } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, errorStatus } from '@/lib/api';
import { messageFromApiError } from '@/lib/user-messages';
import { Card, CardBody } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ErrorState, Loading, Skeleton } from '@/components/ui/feedback';
import { OddsBar } from '@/components/odds-bar';
import { PerpetualTradeCard } from '@/components/perpetual-trade-card';
import { stroopsToXlm, statusLabel, centsToUsd } from '@/lib/format';

export default function PerpetualDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  const { data: perpetual, error, isFetching, refetch } = useQuery({
    queryKey: ['perpetual', id],
    queryFn: () => api.getPerpetual(id),
  });
  const { data: price } = useQuery({
    queryKey: ['perpetualPrice', id],
    queryFn: () => api.getPerpetualPrice(id),
    refetchInterval: 15_000,
    enabled: perpetual?.status === 'watching',
  });
  const { data: state } = useQuery({
    queryKey: ['perpetualState', id],
    queryFn: () => api.getPerpetualState(id),
    refetchInterval: perpetual?.status === 'watching' ? 15_000 : false,
  });
  const { data: fee } = useQuery({
    queryKey: ['perpetualFee', id],
    queryFn: () => api.getPerpetualFee(id),
    enabled: perpetual?.status === 'watching',
    refetchInterval: 15_000,
  });

  if (!perpetual) {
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

  const isOpen = perpetual.status === 'watching';
  const hasCheckpoint = !!state && state.lastPriceAt !== '0';

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:grid-rows-[auto_1fr]">
      <div className="lg:col-span-2">
        <div className="mb-4 flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">XLM/USD</span>
          <Badge tone={isOpen ? 'accent' : 'neutral'}>{statusLabel(perpetual.status)}</Badge>
        </div>
        <h1 className="mb-3 text-2xl font-bold">XLM/USD perpetual</h1>
        <p className="mb-4 text-sm text-[var(--muted)]">
          Never expires. Buy and sell any time. If it is ever wound down, every share pays 0.5 XLM.
        </p>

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
        <PerpetualTradeCard perpetualId={id} />
      </div>

      <Card className="self-start lg:col-span-2">
        <CardBody className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <div>
            <div className="text-[var(--muted)]">Status</div>
            <div className="font-semibold">{statusLabel(perpetual.status)}</div>
          </div>
          {state && (
            <>
              <div>
                <div className="text-[var(--muted)]">Pool (YES/NO)</div>
                <div className="font-semibold">
                  {stroopsToXlm(state.poolYes)} / {stroopsToXlm(state.poolNo)}
                </div>
              </div>
              <div>
                <div className="text-[var(--muted)]">Fee now</div>
                <div className="font-semibold">{fee ? `${(fee.feeBps / 100).toFixed(2)}%` : '…'}</div>
                <div className="text-xs text-[var(--muted)]">
                  {(state.baseFeeBps / 100).toFixed(2)}% → {(state.minFeeBps / 100).toFixed(2)}% as volume grows
                </div>
              </div>
              <div>
                <div className="text-[var(--muted)]">Last observed price</div>
                <div className="font-semibold">{hasCheckpoint ? centsToUsd(state.lastPriceCents) : '—'}</div>
                <div className="text-xs text-[var(--muted)]">
                  {hasCheckpoint ? 'informational only — no effect on trading' : 'no checkpoint recorded yet'}
                </div>
              </div>
            </>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
