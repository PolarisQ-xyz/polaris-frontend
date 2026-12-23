'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, mutationErrorMessage } from '@/lib/api';
import { useAdminKey } from '@/lib/admin-key-provider';
import { Address } from '@/components/ui/address';
import { Card, CardBody } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { centsToUsd, formatDateTime, statusLabel } from '@/lib/format';
import { qk } from '@/lib/query-keys';

/**
 * The last recorded checkpoint, read from the contract's on-chain state
 * rather than kept in component state, so it survives a reload or a
 * navigation away and back (#137). `lastPriceAt === '0'` means
 * `record_price_checkpoint` has never succeeded — same rule as
 * `perpetual/[id]/page.tsx`.
 */
function LastCheckpoint({ contractId }: { contractId: string }) {
  const { data: state } = useQuery({
    queryKey: qk.perpetual.state(contractId),
    queryFn: () => api.getPerpetualState(contractId),
  });
  if (!state || state.lastPriceAt === '0') return null;
  return (
    <div className="mt-1 text-xs text-[var(--muted)]">
      Last checkpoint: {centsToUsd(state.lastPriceCents)} · {formatDateTime(Number(state.lastPriceAt) * 1000)}
    </div>
  );
}

/**
 * `polaris-perpetual`'s admin table — a separate page from `/admin/markets`
 * with `Checkpoint`/`Terminate` actions instead of Settle/Cancel (see
 * `polaris-oracle/README.md`'s "Perpetual markets" for why this stays its
 * own route rather than a merged list with a type badge). `Checkpoint`
 * is admin-triggered, not scheduled — nothing calls it automatically, and
 * it only succeeds if the backend has a real `price_oracle` bundle wired
 * in (`MOCK_REDSTONE_CONTRACT` configured, see that README section) —
 * otherwise it fails with a clear message, shown here like any other error.
 */
export default function AdminPerpetualsPage() {
  const { adminKey } = useAdminKey();
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data: perpetuals, isLoading } = useQuery({
    queryKey: qk.perpetuals.list(),
    queryFn: api.listPerpetuals,
  });

  async function terminate(contractId: string) {
    setBusyId(contractId);
    setError(null);
    try {
      await api.triggerTerminate(adminKey, contractId);
      await queryClient.invalidateQueries({ queryKey: qk.perpetuals.list() });
    } catch (err) {
      setError(mutationErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  async function checkpoint(contractId: string) {
    setBusyId(contractId);
    setError(null);
    try {
      await api.triggerCheckpoint(adminKey, contractId);
      await queryClient.invalidateQueries({ queryKey: qk.perpetual.state(contractId) });
    } catch (err) {
      setError(mutationErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">Perpetuals</h1>

      {error && <p className="mb-4 text-sm text-[var(--no)] break-all">{error}</p>}

      <div className="space-y-3">
        {isLoading && <p className="text-sm text-[var(--muted)]">Loading…</p>}
        {perpetuals?.length === 0 && <p className="text-sm text-[var(--muted)]">No perpetuals yet.</p>}
        {perpetuals?.map((p) => (
          <Card key={p.contractId}>
            <CardBody className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <Address value={p.contractId} className="text-xs text-[var(--faint)]" />
                <div className="text-sm font-semibold">XLM/USD perpetual</div>
                {p.lastError && (
                  <div className="mt-1 text-xs text-[var(--no)] max-w-md break-all">{p.lastError}</div>
                )}
                <LastCheckpoint contractId={p.contractId} />
              </div>
              <div className="flex items-center gap-2">
                <Badge>{statusLabel(p.status)}</Badge>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busyId === p.contractId || p.status !== 'watching'}
                  onClick={() => checkpoint(p.contractId)}
                >
                  Checkpoint
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busyId === p.contractId || p.status !== 'watching'}
                  onClick={() => terminate(p.contractId)}
                >
                  Terminate
                </Button>
              </div>
            </CardBody>
          </Card>
        ))}
      </div>
    </div>
  );
}
