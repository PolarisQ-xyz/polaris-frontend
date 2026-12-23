'use client';

import { use } from 'react';
import { MobileTradeSheet } from '@/components/mobile-trade-sheet';
import { useFormatStroops } from '@/lib/display-currency';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Card, CardBody } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { OddsBar } from '@/components/odds-bar';
import { EmbedCodeButton } from '@/components/embed-code-button';
import { TradeCard } from '@/components/trade-card';
import {
  centsToUsd,
  marketQuestion,
  statusLabel,
  isPollableStatus,
  RESOLUTION_POLL_MS,
  PRICE_POLL_MS,
} from '@/lib/format';
import { qk } from '@/lib/query-keys';
import { useCountdown } from '@/lib/use-countdown';
import { liveQueryOptions } from '@/lib/query-provider';

export default function MarketDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const formatStroops = useFormatStroops();
  const { id } = use(params);
  // Carried by ResultReveal's "Next round is live" link when this market is
  // a resolved predecessor's auto-rolled successor — see TradeCard's
  // `rolloverFromMarketId` doc comment.
  const rolloverFrom = useSearchParams().get('rolloverFrom') ?? undefined;

  const { data: market, isLoading } = useQuery({
    queryKey: qk.market.detail(id),
    queryFn: () => api.getMarket(id),
    refetchInterval: (query) => (isPollableStatus(query.state.data?.status) ? RESOLUTION_POLL_MS : false),
    ...liveQueryOptions,
  });
  // Validate the untrusted `rolloverFrom` param: only honor it when it names a
  // market the backend tracks, on the same feed, already terminal, and created
  // before this one — the relationship `useNextRound` defines. Otherwise the
  // redeem in TradeCard.handleTrade would target an arbitrary contract.
  const { data: rolloverCandidate } = useQuery({
    queryKey: qk.market.detail(rolloverFrom),
    queryFn: () => api.getMarket(rolloverFrom!),
    enabled: !!rolloverFrom,
    retry: false,
  });
  const validRolloverFrom =
    rolloverFrom &&
    rolloverCandidate &&
    market &&
    rolloverCandidate.feedId === market.feedId &&
    !isPollableStatus(rolloverCandidate.status) &&
    rolloverCandidate.status !== 'pending' &&
    new Date(rolloverCandidate.createdAt).getTime() < new Date(market.createdAt).getTime()
      ? rolloverFrom
      : undefined;
  const { data: price } = useQuery({
    queryKey: qk.market.price(id),
    queryFn: () => api.getPrice(id),
    refetchInterval: PRICE_POLL_MS,
    enabled: market?.status === 'watching',
    ...liveQueryOptions,
  });
  const { data: ticker } = useQuery({
    queryKey: qk.ticker(),
    queryFn: api.getXlmUsdPrice,
    refetchInterval: PRICE_POLL_MS,
    enabled: !!market,
  });
  const { data: state } = useQuery({
    queryKey: qk.market.state(id),
    queryFn: () => api.getMarketState(id),
    refetchInterval: isPollableStatus(market?.status) ? RESOLUTION_POLL_MS : false,
    ...liveQueryOptions,
  });
  const { data: fee } = useQuery({
    queryKey: qk.market.fee(id),
    queryFn: () => api.getFee(id),
    enabled: market?.status === 'watching',
    refetchInterval: PRICE_POLL_MS,
    ...liveQueryOptions,
  });

  const isOpen = market?.status === 'watching';
  const countdown = useCountdown(isOpen ? market?.expiry : undefined);

  if (isLoading) {
    return <p className="text-sm text-[var(--muted)]">Loading…</p>;
  }
  if (!market) {
    return <p className="text-sm text-[var(--muted)]">Market unavailable.</p>;
  }

  const strikeCents = market.strikePriceCents;
  const nowCents = ticker?.priceCents;
  const distancePct =
    nowCents != null && strikeCents > 0 ? ((nowCents - strikeCents) / strikeCents) * 100 : null;

  return (
    <MobileTradeSheet
      trade={
        <TradeCard
          marketId={id}
          rolloverFromMarketId={rolloverFrom}
          className="max-h-[70vh] overflow-y-auto rounded-none border-0 bg-transparent shadow-none lg:max-h-none lg:overflow-visible lg:rounded-2xl lg:border lg:border-[var(--line)] lg:bg-[var(--surface)] lg:shadow-sm"
          bodyClassName="p-0 lg:p-5"
        />
      }
    >
      <div className="mb-4 flex items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--faint)]">XLM/USD</span>
        <Badge>{statusLabel(market.status)}</Badge>
      </div>
      <h1 className="mb-3 text-2xl font-bold">{marketQuestion(market)}</h1>

      <div className="mb-4 text-sm text-[var(--muted)]">
        {nowCents != null ? (
          <>
            XLM now: <span className="font-semibold text-[var(--ink)]">{centsToUsd(nowCents)}</span>
            {distancePct != null && (
              <span className="ml-1">
                ({distancePct >= 0 ? '▲' : '▼'} {Math.abs(distancePct).toFixed(1)}%{' '}
                {distancePct >= 0 ? 'above' : 'below'} strike)
              </span>
            )}
          </>
        ) : (
          <span>XLM now: —</span>
        )}
      </div>

      <div className="mb-4">
        <EmbedCodeButton contractId={id} />
      </div>

      {price && (
        <Card className="mb-4">
          <CardBody>
            <OddsBar yesBps={price.yesBps} noBps={price.noBps} />
          </CardBody>
        </Card>
      )}

      <Card>
        <CardBody className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <div>
            <div className="text-[var(--faint)]">Strike</div>
            <div className="font-semibold">{centsToUsd(market.strikePriceCents)}</div>
          </div>
          <div>
            <div className="text-[var(--faint)]">Status</div>
            <div className="font-semibold">
              {isOpen ? countdown : statusLabel(market.status)}
            </div>
          </div>
          {state && (
            <>
              <div>
                <div className="text-[var(--faint)]">Pool (YES/NO)</div>
                <div className="font-semibold">
                  {formatStroops(state.poolYes)} / {formatStroops(state.poolNo)}
                </div>
              </div>
              <div>
                <div className="text-[var(--faint)]">Fee now</div>
                <div className="font-semibold">{fee ? `${(fee.feeBps / 100).toFixed(2)}%` : '…'}</div>
                <div className="text-xs text-[var(--faint)]">
                  {(state.baseFeeBps / 100).toFixed(2)}% → {(state.minFeeBps / 100).toFixed(2)}% as volume
                  grows
                </div>
              </div>
            </>
          )}
        </CardBody>
      </Card>
    </MobileTradeSheet>
  );
}
