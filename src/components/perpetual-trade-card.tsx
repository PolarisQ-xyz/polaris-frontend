'use client';

import { useQuery } from '@tanstack/react-query';
import { api, errorStatus } from '@/lib/api';
import { useWallet } from '@/lib/wallet-provider';
import { Card, CardBody } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/feedback';
import { PositionLine, TradeFormSkeleton } from '@/components/trade-card';
import { TradeForm, TradeStatus } from '@/components/trade-form';
import { stroopsToXlm } from '@/lib/format';
import { redeemableValue } from '@/lib/portfolio';
import { useTrade } from '@/lib/use-trade';

/**
 * `polaris-perpetual`'s trade card — separate from `TradeCard` because what
 * surrounds the trading differs: a classic market ends in one result, with
 * winners, collecting and a next round, while this one is held and traded
 * until `terminate()` and never has a winner. The trading itself is the same
 * contract math and the same `TradeForm`.
 */
export function PerpetualTradeCard({ perpetualId, className }: { perpetualId: string; className?: string }) {
  const { wallet } = useWallet();
  const trade = useTrade('perpetual');

  const perpetualQuery = useQuery({
    queryKey: ['perpetual', perpetualId],
    queryFn: () => api.getPerpetual(perpetualId),
  });
  const listedOpen = perpetualQuery.data?.status === 'watching';
  const stateQuery = useQuery({
    queryKey: ['perpetualState', perpetualId],
    queryFn: () => api.getPerpetualState(perpetualId),
    refetchInterval: listedOpen ? 15_000 : false,
  });
  const feeQuery = useQuery({
    queryKey: ['perpetualFee', perpetualId],
    queryFn: () => api.getPerpetualFee(perpetualId),
    enabled: listedOpen,
    refetchInterval: 15_000,
  });
  const { data: position } = useQuery({
    queryKey: ['perpetualPosition', perpetualId, wallet?.address],
    queryFn: () => api.getPerpetualPosition(perpetualId, wallet!.address),
    enabled: !!wallet,
    refetchInterval: listedOpen ? 30_000 : false,
  });

  const failed = [perpetualQuery, stateQuery, feeQuery].filter((q) => q.isError && !q.data);
  if (failed.length > 0) {
    if (errorStatus(perpetualQuery.error) === 404) return null;
    return (
      <ErrorState
        title="Couldn't load trading"
        onRetry={() => failed.forEach((q) => void q.refetch())}
        retrying={failed.some((q) => q.isFetching)}
      />
    );
  }

  const state = stateQuery.data;
  const pos = position ? { yes: BigInt(position.yes), no: BigInt(position.no) } : null;
  const holds = !!pos && (pos.yes > 0n || pos.no > 0n);
  // Termination pays the same 0.5 per share as a cancelled classic market.
  const payout = state?.status === 'Terminated' && pos ? redeemableValue('Cancelled', pos) : 0n;

  let body: React.ReactNode;
  if (!perpetualQuery.data || !state || (listedOpen && !feeQuery.data)) {
    body = <TradeFormSkeleton />;
  } else if (listedOpen && state.status === 'Open') {
    body = (
      <TradeForm
        kind="perpetual"
        contractId={perpetualId}
        poolYes={BigInt(state.poolYes)}
        poolNo={BigInt(state.poolNo)}
        feeBps={feeQuery.data!.feeBps}
        position={pos}
        trade={trade}
      />
    );
  } else {
    body = (
      <div className="space-y-3">
        <p className="text-sm text-[var(--muted)]">
          {holds ? 'This market has ended. Every share pays 0.5 XLM, whichever side it is on.' : 'Trading is closed.'}
        </p>
        {payout > 0n && (
          <Button
            className="w-full"
            disabled={trade.phase !== null}
            onClick={() =>
              void trade.run(
                wallet!,
                { contractId: perpetualId, fn: 'redeem', args: {} },
                `Collected. ${stroopsToXlm(payout)} XLM is back in your balance.`,
              )
            }
          >
            {trade.phase ? 'Collecting…' : `Collect ${stroopsToXlm(payout)} XLM`}
          </Button>
        )}
      </div>
    );
  }

  return (
    <Card className={className}>
      <CardBody>
        {body}
        {holds && <PositionLine yes={pos.yes} no={pos.no} />}
        <TradeStatus result={trade.result} />
      </CardBody>
    </Card>
  );
}
