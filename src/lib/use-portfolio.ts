import { useQueries, useQuery } from '@tanstack/react-query';
import { api, type WatchedMarket } from './api';
import { didWin, markToMarket, redeemableValue, type MarketStatus, type Position } from './portfolio';
import {
  contractKey,
  loadRememberedContracts,
  mergeContracts,
  settleWithLimit,
  type ContractRef,
} from './portfolio-contracts';
import { useWallet } from './wallet-provider';

export interface PortfolioRow extends ContractRef {
  position: Position;
  /** Perpetuals only ever report `Open` or `Cancelled`: `terminate` pays exactly what a cancelled market does. */
  status: MarketStatus;
  /** Marked at current odds while open, exact payout once closed. */
  value: bigint;
  won: boolean | null;
}

const holdsAny = (p: Position) => p.yes > 0n || p.no > 0n;

async function fetchPosition({ contractId, contractKind }: ContractRef, address: string): Promise<Position> {
  const get = contractKind === 'market' ? api.getPosition : api.getPerpetualPosition;
  const { yes, no } = await get(contractId, address);
  return { yes: BigInt(yes), no: BigInt(no) };
}

/** `null` when the wallet holds nothing there, which costs one request instead of three. */
async function fetchRow(ref: ContractRef, address: string): Promise<PortfolioRow | null> {
  const position = await fetchPosition(ref, address);
  if (!holdsAny(position)) return null;
  const isMarket = ref.contractKind === 'market';
  let status: MarketStatus;
  if (isMarket) status = (await api.getMarketState(ref.contractId)).status;
  else status = (await api.getPerpetualState(ref.contractId)).status === 'Open' ? 'Open' : 'Cancelled';
  if (status !== 'Open') {
    return { ...ref, position, status, value: redeemableValue(status, position), won: didWin(status, position) };
  }
  const price = await (isMarket ? api.getPrice(ref.contractId) : api.getPerpetualPrice(ref.contractId));
  return { ...ref, position, status, value: markToMarket(position, price.yesBps, price.noBps), won: null };
}

/**
 * Everything the signed-in wallet holds.
 *
 * Where to look comes from the backend's activity log plus what this device
 * remembers trading. Neither can prove a wallet holds nothing elsewhere:
 * shares can arrive by a direct on-chain `transfer`, and the log is
 * best-effort. So those two only decide what shows FIRST. The portfolio page
 * passes `checkEverything`, which then looks through every other contract in
 * the background, one cheap position read each and a few at a time, and adds
 * whatever it finds. Pages that only need a total skip that, unless the
 * backend has no activity log, when it is the only way to know.
 */
export function usePortfolio({ checkEverything }: { checkEverything: boolean }) {
  const { wallet } = useWallet();
  const address = wallet?.address;

  const known = useQuery({
    queryKey: ['portfolio-contracts', address],
    queryFn: async () => {
      const remembered = loadRememberedContracts(address!);
      try {
        const { contracts } = await api.getWalletActivity(address!);
        return { refs: mergeContracts(contracts, remembered), complete: true };
      } catch {
        // Old backend, or it's struggling: fall back to checking everything.
        return { refs: remembered, complete: false };
      }
    },
    enabled: !!address,
  });

  const needsFullCheck = !!known.data && (checkEverything || !known.data.complete);
  const markets = useQuery({ queryKey: ['markets'], queryFn: api.listMarkets, enabled: needsFullCheck });
  const perpetuals = useQuery({ queryKey: ['perpetuals'], queryFn: api.listPerpetuals, enabled: needsFullCheck });

  const everything = useQuery({
    queryKey: ['portfolio-check', address],
    queryFn: async () => {
      const skip = new Set(known.data!.refs.map(contractKey));
      const rest: ContractRef[] = [
        ...perpetuals.data!.map((p) => ({ contractId: p.contractId, contractKind: 'perpetual' as const })),
        ...markets.data!.map((m) => ({ contractId: m.contractId, contractKind: 'market' as const })),
      ].filter((ref) => !skip.has(contractKey(ref)));
      const results = await settleWithLimit(rest, 4, (ref) => fetchPosition(ref, address!));
      return {
        held: rest.filter((_, i) => {
          const r = results[i];
          return r.status === 'fulfilled' && holdsAny(r.value);
        }),
        unchecked: results.filter((r) => r.status === 'rejected').length,
      };
    },
    enabled: needsFullCheck && !!address && !!markets.data && !!perpetuals.data,
    staleTime: 5 * 60_000,
  });

  const refs = mergeContracts(known.data?.refs ?? [], everything.data?.held ?? []);
  const rowQueries = useQueries({
    queries: refs.map((ref) => ({
      queryKey: ['portfolio-row', ref.contractKind, ref.contractId, address],
      queryFn: () => fetchRow(ref, address!),
      enabled: !!address,
      refetchInterval: (query: { state: { data?: PortfolioRow | null } }) =>
        query.state.data?.status === 'Open' ? 30_000 : (false as const),
    })),
  });

  const rows = rowQueries.map((q) => q.data).filter((r) => !!r);
  const listsFailed = needsFullCheck && (markets.isError || perpetuals.isError);
  const failedRows = rowQueries.filter((q) => q.isError && !q.data).length;

  return {
    rows,
    total: rows.reduce((sum, r) => sum + r.value, 0n),
    /** Nothing can be said yet about the places we expect positions. */
    loading: !!wallet && (known.isPending || rowQueries.some((q) => q.isPending)),
    /** The background look through the remaining contracts is still going. */
    checking: needsFullCheck && !listsFailed && everything.isPending,
    /** How many contracts we could not read, or `'all'` if not even the lists loaded. */
    unchecked: listsFailed ? ('all' as const) : failedRows + (everything.data?.unchecked ?? 0),
    marketById: new Map<string, WatchedMarket>((markets.data ?? []).map((m) => [m.contractId, m])),
    retry: () => {
      if (markets.isError) void markets.refetch();
      if (perpetuals.isError) void perpetuals.refetch();
      if (everything.data?.unchecked) void everything.refetch();
      for (const q of rowQueries) if (q.isError) void q.refetch();
    },
  };
}
