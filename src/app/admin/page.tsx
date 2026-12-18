'use client';

import { useQuery } from '@tanstack/react-query';
import { api, messageFromApiError } from '@/lib/api';
import { useAdminKey } from '@/lib/admin-key-provider';
import { Button } from '@/components/ui/button';
import { Card, CardBody } from '@/components/ui/card';
import { BarList } from '@/components/admin/bar-list';
import { statusLabel, stroopsToXlm } from '@/lib/format';
import { qk } from '@/lib/query-keys';

/**
 * Relabels raw backend status keys to their customer-facing names. Counts are
 * summed per label because two raw statuses can share one (e.g. `pending` and
 * `settling` both read "Settling"), and `BarList` keys rows by label.
 */
function statusBarItems(counts: Record<string, number>) {
  const byLabel = new Map<string, number>();
  for (const [status, count] of Object.entries(counts)) {
    const label = statusLabel(status);
    byLabel.set(label, (byLabel.get(label) ?? 0) + count);
  }
  return Array.from(byLabel, ([label, value]) => ({
    label,
    value,
    formattedValue: value.toString(),
  }));
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardBody>
        <div className="text-xs font-semibold uppercase tracking-wide text-[var(--faint)]">{label}</div>
        <div className="mt-1 text-2xl font-bold tabular-nums">{value}</div>
      </CardBody>
    </Card>
  );
}

export default function AdminOverviewPage() {
  const { adminKey } = useAdminKey();
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: qk.admin.overview(adminKey),
    queryFn: () => api.getAdminOverview(adminKey),
    refetchInterval: 30_000,
  });

  // A failed background refetch keeps showing the last good data.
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
      <h1 className="mb-6 text-2xl font-bold">Overview</h1>

      <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatTile label="Markets" value={data.totalMarkets.toString()} />
        <StatTile label="Perpetuals" value={data.totalPerpetuals.toString()} />
        <StatTile
          label="Vault balance"
          value={data.vaultBalanceStroops ? `${stroopsToXlm(data.vaultBalanceStroops)} XLM` : '—'}
        />
        <StatTile label="Wallet actions logged" value={data.totalWalletActions.toString()} />
        <StatTile
          label="Settlement checks"
          value={(
            data.settlementChecksByOutcome.ok +
            data.settlementChecksByOutcome.skipped +
            data.settlementChecksByOutcome.failed
          ).toString()}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card>
          <CardBody>
            <h2 className="mb-3 text-sm font-semibold">Markets by status</h2>
            <BarList items={statusBarItems(data.marketsByStatus)} />
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <h2 className="mb-3 text-sm font-semibold">Perpetuals by status</h2>
            {Object.keys(data.perpetualsByStatus).length === 0 ? (
              <p className="text-xs text-[var(--faint)]">No perpetuals yet.</p>
            ) : (
              <BarList items={statusBarItems(data.perpetualsByStatus)} />
            )}
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <h2 className="mb-3 text-sm font-semibold">Settlement checks by outcome</h2>
            <BarList
              items={Object.entries(data.settlementChecksByOutcome).map(([outcome, count]) => ({
                label: outcome,
                value: count,
                formattedValue: count.toString(),
              }))}
            />
            {data.settlementChecksByOutcome.ok +
              data.settlementChecksByOutcome.skipped +
              data.settlementChecksByOutcome.failed ===
              0 && (
              <p className="mt-3 text-xs text-[var(--faint)]">
                Empty in this environment by design — see the Fraud &amp; Trust page.
              </p>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
