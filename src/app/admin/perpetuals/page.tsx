'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, mutationErrorMessage, type WatchedPerpetual } from '@/lib/api';
import { useAdminKey } from '@/lib/admin-key-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody } from '@/components/ui/card';
import { centsToUsd, shortAddress, statusLabel } from '@/lib/format';
import { qk } from '@/lib/query-keys';

type PerpetualAction = 'checkpoint' | 'terminate';

export default function AdminPerpetualsPage() {
  const { adminKey } = useAdminKey();
  const queryClient = useQueryClient();

  const { data: perpetuals, isLoading, isError, error: loadError, refetch } = useQuery({
    queryKey: qk.perpetuals.list(),
    queryFn: api.listPerpetuals,
  });

  async function recordCheckpoint(contractId: string) {
    if (!adminKey) return;
    const cents = Number(checkpointPrice);
    if (!Number.isFinite(cents) || cents <= 0) {
      setActionError('Enter a positive price in cents.');
      return;
    }
    setBusyId(contractId);
    setActionError(null);
    try {
      const result = await api.triggerCheckpoint(adminKey, contractId);
      setLastCheckpoint((prev) => ({ ...prev, [contractId]: centsToUsd(result.lastPriceCents) }));
      await queryClient.invalidateQueries({ queryKey: qk.perpetuals.list() });
    } catch (err) {
      setActionError(mutationErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  async function terminate(contractId: string) {
    if (!adminKey) return;
    setBusyId(contractId);
    setActionError(null);
    try {
      await api.triggerTerminate(adminKey, contractId);
      await queryClient.invalidateQueries({ queryKey: qk.perpetual.state(contractId) });
    } catch (err) {
      setActionError(mutationErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Perpetuals</h1>
        <Button variant="outline" onClick={() => void refetch()}>
          Refresh
        </Button>
      </div>

      {isError && <p className="text-sm text-red-500">{mutationErrorMessage(loadError)}</p>}
      {action.isError && <p className="text-sm text-red-500">{mutationErrorMessage(action.error)}</p>}

      <div className="space-y-3">
        {isLoading ? (
          <p className="text-sm text-[var(--muted)]">Loading…</p>
        ) : perpetuals?.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">No perpetuals found.</p>
        ) : null}
        {perpetuals?.map((p) => (
          <PerpetualRow
            key={p.contractId}
            perpetual={p}
            canAct={Boolean(adminKey)}
            busy={busyId === p.contractId}
            onAction={(kind) => action.mutate({ kind, contractId: p.contractId })}
          />
        ))}
      </div>
    </div>
  );
}

function PerpetualRow({
  perpetual,
  canAct,
  busy,
  onAction,
}: {
  perpetual: WatchedPerpetual;
  canAct: boolean;
  busy: boolean;
  onAction: (kind: PerpetualAction) => void;
}) {
  const { data: state } = useQuery({
    queryKey: qk.perpetual.state(perpetual.contractId),
    queryFn: () => api.getPerpetualState(perpetual.contractId),
  });

  // Only a `watching` perpetual can be checkpointed or terminated; both controls
  // go inert once it is `terminated`.
  const isOpen = perpetual.status === 'watching';
  const disabled = !canAct || busy || !isOpen;

  return (
    <Card>
      <CardBody className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-mono text-xs text-[var(--faint)]">{shortAddress(perpetual.contractId)}</div>
          <div className="text-sm font-semibold">XLM/USD perpetual</div>
          {perpetual.lastError && (
            <div className="mt-1 text-xs text-[var(--no)] max-w-md break-all">{perpetual.lastError}</div>
          )}
          {state && state.lastPriceAt !== '0' && (
            <div className="mt-1 text-xs text-[var(--muted)]">Last checkpoint: {centsToUsd(state.lastPriceCents)}</div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Badge>{statusLabel(perpetual.status)}</Badge>
          <Button size="sm" variant="outline" disabled={disabled} onClick={() => onAction('checkpoint')}>
            Checkpoint
          </Button>
          <Button size="sm" variant="outline" disabled={disabled} onClick={() => onAction('terminate')}>
            Terminate
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}
