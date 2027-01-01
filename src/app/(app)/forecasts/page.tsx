'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { useWallet } from '@/lib/wallet-provider';
import { api, type WatchedMarket } from '@/lib/api';
import { AuthControls } from '@/components/auth-controls';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card, CardBody } from '@/components/ui/card';
import { TrackRecordCard } from '@/components/track-record';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Loading, Skeleton } from '@/components/ui/feedback';
import { stroopsToXlm } from '@/lib/format';
import { closingTime, sideText } from '@/lib/market-line';
import { useNow } from '@/lib/use-now';
import { usePortfolio, type PortfolioRow } from '@/lib/use-portfolio';

function RowBadge({ row }: { row: PortfolioRow }) {
  if (row.status === 'Open') return <Badge tone="accent">open</Badge>;
  if (row.status === 'Cancelled') return <Badge>{row.contractKind === 'market' ? 'cancelled' : 'ended'}</Badge>;
  return row.won ? <Badge tone="yes">came true</Badge> : <Badge tone="no">didn’t</Badge>;
}

function PositionRow({ row, market: listed }: { row: PortfolioRow; market?: WatchedMarket }) {
  const isMarket = row.contractKind === 'market';
  const { data: fetched } = useQuery({
    queryKey: ['market', row.contractId],
    queryFn: () => api.getMarket(row.contractId),
    enabled: isMarket && !listed,
  });
  const market = listed ?? fetched;
  const { yes, no } = row.position;
  const now = useNow();
  const title = !isMarket
    ? 'XLM/USD perpetual'
    : market
      ? `XLM ${[yes > 0n && sideText(market.strikePriceCents, 'Yes'), no > 0n && sideText(market.strikePriceCents, 'No')]
          .filter(Boolean)
          .join(' and ')}`
      : 'XLM …';

  return (
    <Link href={`/${isMarket ? 'market' : 'perpetual'}/${row.contractId}`} className="block">
      <Card className="transition-shadow hover:shadow-md">
        <CardBody className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="font-semibold">{title}</div>
            <div className="mt-1 text-sm text-[var(--muted)]">
              {isMarket
                ? market && `${market.expiry * 1000 > now ? 'Closes' : 'Closed'} ${closingTime(market.expiry, now)}`
                : [yes > 0n && `${stroopsToXlm(yes)} YES`, no > 0n && `${stroopsToXlm(no)} NO`].filter(Boolean).join(' / ')}
            </div>
          </div>
          <div className="shrink-0 text-right">
            <div className="text-sm font-semibold">
              {row.status === 'Open' && '≈ '}
              {stroopsToXlm(row.value)} XLM
            </div>
            <div className="mt-1 flex items-center justify-end gap-2">
              {row.status !== 'Open' && row.value > 0n && (
                <span className="text-xs font-semibold text-[var(--accent-ink)]">Collect →</span>
              )}
              <RowBadge row={row} />
            </div>
          </div>
        </CardBody>
      </Card>
    </Link>
  );
}

export default function PortfolioPage() {
  const { wallet, restoring } = useWallet();
  const { rows, loading, checking, unchecked, marketById, retry } = usePortfolio({ checkEverything: true });

  const skeleton = (
    <Loading label="Loading your positions" className="space-y-3">
      <Skeleton className="h-20" />
      <Skeleton className="h-20" />
    </Loading>
  );

  // Money waiting to be collected first, then live positions, then losses.
  const rank = (r: PortfolioRow) => (r.status === 'Open' ? 1 : r.value > 0n ? 0 : 2);
  const sorted = [...rows].sort((a, b) => rank(a) - rank(b));

  let body: React.ReactNode;
  if (restoring) body = skeleton;
  else if (!wallet) {
    body = (
      <Card className="max-w-sm">
        <CardBody>
          <p className="mb-4 text-sm">Sign in to see your forecasts and how well you judged them.</p>
          <AuthControls />
        </CardBody>
      </Card>
    );
  } else {
    body = (
      <>
        <TrackRecordCard address={wallet.address} />
        {sorted.length > 0 && (
          <p className="mb-4 text-sm text-[var(--muted)]">
            Open forecasts show an estimate of what they are worth now. Finished ones show exactly what you can collect.
          </p>
        )}
        <div className="space-y-3">
          {sorted.map((row) => (
            <PositionRow key={`${row.contractKind}:${row.contractId}`} row={row} market={marketById.get(row.contractId)} />
          ))}
          {rows.length === 0 && (loading || checking) && skeleton}
        </div>
        {checking && rows.length > 0 && (
          <p role="status" className="mt-4 text-sm text-[var(--muted)]">
            Checking other markets for anything you hold…
          </p>
        )}
        {unchecked !== 0 && (
          <div role="alert" className="mt-4 text-sm">
            <p>
              {unchecked === 'all'
                ? "We couldn't load the list of markets, so some positions may be missing."
                : `We couldn't check ${unchecked} ${unchecked === 1 ? 'market' : 'markets'}, so some positions may be missing.`}
            </p>
            <Button variant="outline" className="mt-2" onClick={retry}>
              Try again
            </Button>
          </div>
        )}
        {rows.length === 0 && !loading && !checking && unchecked === 0 && (
          <EmptyState title="No forecasts yet">
            <p>Make one, say how sure you are, and come back to see how you did.</p>
            <Link href="/trade" className={buttonVariants({ className: 'mt-5' })}>
              Make your first forecast
            </Link>
          </EmptyState>
        )}
      </>
    );
  }

  return (
    <div>
      <h1 className="mb-4 text-3xl font-bold tracking-tight">My forecasts</h1>
      {body}
    </div>
  );
}
