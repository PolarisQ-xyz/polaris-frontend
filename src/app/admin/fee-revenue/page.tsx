'use client';

import { useQuery } from '@tanstack/react-query';
import { api, messageFromApiError } from '@/lib/api';
import { useAdminKey } from '@/lib/admin-key-provider';
import { Card, CardBody } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { BarList } from '@/components/admin/bar-list';
import { stroopsToXlm, shortAddress } from '@/lib/format';
import { qk } from '@/lib/query-keys';

export default function AdminFeeRevenuePage() {
  const { adminKey } = useAdminKey();
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: qk.admin.feeRevenue(adminKey),
    queryFn: () => api.getAdminFeeRevenue(adminKey),
    refetchInterval: 30_000,
  });

  if (error && !data && !isLoading) {
    return (
      <div role="alert" className="space-y-3">
        <p className="text-sm text-[var(--no)] break-all">{messageFromApiError(error)}</p>
        <Button size="sm" variant="outline" onClick={() => void refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  if (isLoading || !data) {
    return <p className="text-sm text-[var(--muted)]">Loading…</p>;
  }

  return (
    <div>
      <h1 className="mb-2 text-2xl font-bold">Fee Revenue</h1>
      <p className="mb-6 text-sm text-[var(--muted)]">
        Estimated, not a ledger truth — captured live per trade (the contract&apos;s fee curve depends on a
        market&apos;s pool state at the moment of the trade, which isn&apos;t recoverable after the fact).
        Counts only <code className="text-xs">buy</code>/<code className="text-xs">sell</code> — the only two
        actions that pay a fee.
      </p>

      <Card className="mb-6">
        <CardBody>
          <div className="text-xs font-semibold uppercase tracking-wide text-[var(--faint)]">
            Total (estimated), {data.sampleSize} trade{data.sampleSize === 1 ? '' : 's'}
          </div>
          <div className="mt-1 text-2xl font-bold tabular-nums">{stroopsToXlm(data.totalStroops)} XLM</div>
        </CardBody>
      </Card>

      <Card>
        <CardBody>
          <h2 className="mb-3 text-sm font-semibold">By market</h2>
          <BarList
            items={data.byMarket.map((m) => ({
              label: shortAddress(m.contractId),
              value: Number(stroopsToXlm(m.stroops, 7)),
              formattedValue: `${stroopsToXlm(m.stroops)} XLM`,
            }))}
          />
        </CardBody>
      </Card>
    </div>
  );
}
