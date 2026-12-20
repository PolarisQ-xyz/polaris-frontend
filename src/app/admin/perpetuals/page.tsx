'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, messageFromApiError, mutationErrorMessage, type WatchedPerpetual } from '@/lib/api';
import { useAdminKey } from '@/lib/admin-key-provider';
import { Address } from '@/components/ui/address';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody } from '@/components/ui/card';
import { centsToUsd, statusLabel } from '@/lib/format';
import { qk } from '@/lib/query-keys';

type PerpetualAction = 'checkpoint' | 'terminate';

export default function AdminPerpetualsPage() {
  const { adminKey } = useAdminKey();
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const {
    data: perpetuals,
    isLoading,
    error: loadError,
    refetch,
  } = useQuery({ queryKey: qk.perpetuals.list(), queryFn: api.listPerpetuals });

  async function act(action: PerpetualAction, contractId: string) {
    if (!adminKey) return;
    setBusyId(contractId);
    setActionError(null);
    try {
      if (action === 'checkpoint') await api.triggerCheckpoint(adminKey, contractId);
      else await api.triggerTerminate(adminKey, contractId);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.perpetuals.list() }),
        queryClient.invalidateQueries({ queryKey: qk.perpetual.state(contractId) }),
      ]);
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
        <Button variant="outline" onClick={() => void refetch()} disabled={isLoading}>
          Refresh
        </Button>
      </div>

      {actionError && <p className="text-sm text-[var(--no)] break-all">{actionError}</p>}

      {isLoading ? (
        <p className="text-sm text-[var(--muted)]">Loading…</p>
      ) : loadError ? (
        <p className="text-sm text-[var(--no)]">{messageFromApiError(loadError)}</p>
      ) : !perpetuals || perpetuals.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">No perpetuals found.</p>
      ) : (
        <ul className="space-y-3">
          {perpetuals.map((p) => (
            <li key={p.contractId}>
              <PerpetualCard perpetual={p} busy={busyId === p.contractId} onAction={act} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PerpetualCard({
  perpetual,
  busy,
  onAction,
}: {
  perpetual: WatchedPerpetual;
  busy: boolean;
  onAction: (action: PerpetualAction, contractId: string) => Promise<void>;
}) {
  const { contractId } = perpetual;
  const terminated = perpetual.status === 'terminated';

  // Read the last checkpoint from on-chain state rather than remembering the
  // last action's response, so it survives a reload (#137).
  const { data: state, error: stateError } = useQuery({
    queryKey: qk.perpetual.state(contractId),
    queryFn: () => api.getPerpetualState(contractId),
  });
  const hasCheckpoint = !!state && state.lastPriceAt !== '0';

  return (
    <Card>
      <CardBody className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Address value={contractId} />
          <div className="text-sm font-semibold">
            <Link href={`/perpetual/${contractId}`} className="hover:underline">
              XLM/USD perpetual
            </Link>
          </div>
          <div className="text-xs text-[var(--muted)]">
            Last checkpoint: {hasCheckpoint ? centsToUsd(state.lastPriceCents) : '—'}
          </div>
          {stateError && (
            <div className="text-xs text-[var(--no)] max-w-md break-all">
              {messageFromApiError(stateError)}
            </div>
          )}
          {perpetual.lastError && (
            <div className="text-xs text-[var(--no)] max-w-md break-all">{perpetual.lastError}</div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={terminated ? 'neutral' : 'accent'}>{statusLabel(perpetual.status)}</Badge>
          <Button
            size="sm"
            variant="outline"
            disabled={busy || terminated}
            onClick={() => void onAction('checkpoint', contractId)}
          >
            Checkpoint
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={busy || terminated}
            onClick={() => void onAction('terminate', contractId)}
          >
            Terminate
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}
