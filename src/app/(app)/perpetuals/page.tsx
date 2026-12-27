'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { api, type WatchedPerpetual } from '@/lib/api';
import { messageFromApiError } from '@/lib/user-messages';
import { Card, CardBody } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { EmptyState, ErrorState, Loading, Skeleton } from '@/components/ui/feedback';
import { OddsBar } from '@/components/odds-bar';
import { statusLabel } from '@/lib/format';

function PerpetualCard({ perpetual }: { perpetual: WatchedPerpetual }) {
  const open = perpetual.status === 'watching';
  const { data: price } = useQuery({
    queryKey: ['perpetualPrice', perpetual.contractId],
    queryFn: () => api.getPerpetualPrice(perpetual.contractId),
    enabled: open,
    refetchInterval: 15_000,
  });

  return (
    <Link href={`/perpetual/${perpetual.contractId}`}>
      <Card className="transition-shadow hover:shadow-md">
        <CardBody>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">XLM/USD perpetual</h2>
            <Badge tone={open ? 'accent' : 'neutral'}>{statusLabel(perpetual.status)}</Badge>
          </div>
          {price ? (
            <OddsBar yesBps={price.yesBps} noBps={price.noBps} />
          ) : (
            <div className="h-2 w-full rounded-full bg-[var(--surface-2)]" />
          )}
          <div className="mt-3 text-xs text-[var(--muted)]">{open ? 'Never expires' : 'Ended'}</div>
        </CardBody>
      </Card>
    </Link>
  );
}

/**
 * `polaris-perpetual`'s own list page — a separate route from `/markets`,
 * not a merged feed with a type badge (see `polaris-oracle/README.md`'s
 * "Perpetual markets" for why: the two contracts have different enough
 * shapes that a shared schema/list would need a pile of fields meaningless
 * for one kind or the other).
 */
export default function AllPerpetualsPage() {
  const { data: perpetuals, error, isFetching, refetch } = useQuery({
    queryKey: ['perpetuals'],
    queryFn: api.listPerpetuals,
    refetchInterval: 30_000,
  });
  // Open ones first; the sort is stable, so each group keeps its order.
  const sorted = perpetuals && [...perpetuals].sort((a, b) => +(b.status === 'watching') - +(a.status === 'watching'));

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold">Perpetuals</h1>
      <p className="mb-6 text-sm text-[var(--muted)]">XLM/USD markets that never expire. Buy and sell any time.</p>

      {!sorted && error && (
        <ErrorState
          title="Couldn't load perpetuals"
          detail={messageFromApiError(error)}
          onRetry={() => void refetch()}
          retrying={isFetching}
        />
      )}
      {!sorted && !error && (
        <Loading label="Loading perpetuals" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
        </Loading>
      )}
      {sorted?.length === 0 && (
        <EmptyState title="No perpetuals yet">The first one will show up here as soon as it opens.</EmptyState>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sorted?.map((p) => (
          <PerpetualCard key={p.contractId} perpetual={p} />
        ))}
      </div>
    </div>
  );
}
