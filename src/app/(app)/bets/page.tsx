'use client';

import { useFormatStroops } from '@/lib/display-currency';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { useWallet } from '@/lib/wallet-provider';
import { api } from '@/lib/api';
import { Card, CardBody } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { RedeemableBanner } from '@/components/redeemable-banner';
import { centsToUsd, marketQuestion, stroopsToXlm } from '@/lib/format';
import { didWin, markToMarket, redeemableValue, type MarketStatus } from '@/lib/portfolio';
import { qk } from '@/lib/query-keys';

/**
 * Fetches only the position for a single market/perpetual. Returns `null`
 * when the wallet holds nothing, so the parent can skip mounting the full
 * row (and its market/state/price queries) for markets the user doesn't
 * hold — keeping request count proportional to positions held rather than
 * to the total number of markets ever created.
 */
function PositionGate({
  contractId,
  kind,
  children,
}: {
  contractId: string;
  kind: 'market' | 'perpetual';
  children: React.ReactNode;
}) {
  const { wallet } = useWallet();
  // Same keys the rows use, so a row mounted behind this gate reads the
  // cached position instead of fetching it a second time.
  const { data: position } = useQuery({
    queryKey:
      kind === 'market'
        ? qk.market.position(contractId, wallet?.address)
        : qk.perpetual.position(contractId, wallet?.address),
    queryFn: () =>
      kind === 'market'
        ? api.getPosition(contractId, wallet!.address)
        : api.getPerpetualPosition(contractId, wallet!.address),
    enabled: !!wallet,
  });

  if (!position) return null;
  if (BigInt(position.yes) === 0n && BigInt(position.no) === 0n) return null;
  return <>{children}</>;
}

function PositionRow({ contractId }: { contractId: string }) {
  const formatStroops = useFormatStroops();
  const { wallet } = useWallet();
  const { data: market } = useQuery({
    queryKey: qk.market.detail(contractId),
    queryFn: () => api.getMarket(contractId),
  });
  const { data: state } = useQuery({
    queryKey: qk.market.state(contractId),
    queryFn: () => api.getMarketState(contractId),
  });
  const { data: position } = useQuery({
    queryKey: qk.market.position(contractId, wallet?.address),
    queryFn: () => api.getPosition(contractId, wallet!.address),
    enabled: !!wallet,
  });
  const { data: price } = useQuery({
    queryKey: qk.market.price(contractId),
    queryFn: () => api.getPrice(contractId),
    enabled: state?.status === 'Open',
  });

  if (!market || !state || !position) return null;
  const pos = { yes: BigInt(position.yes), no: BigInt(position.no) };
  if (pos.yes === 0n && pos.no === 0n) return null;

  const status = state.status as MarketStatus;
  // While an open market's price is still loading there is nothing honest to
  // show — `redeemableValue('Open', ...)` is 0 by design — so render a
  // placeholder rather than a computed value.
  const value =
    status === 'Open'
      ? price
        ? markToMarket(pos, price.yesBps, price.noBps)
        : null
      : redeemableValue(status, pos);
  const win = didWin(status, pos);

  const isRedeemable = status !== 'Open';

  return (
    <Link href={`/market/${contractId}`}>
      <Card className="transition-shadow hover:shadow-md">
        {isRedeemable && <RedeemableBanner />}
        <CardBody className="flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold">{marketQuestion(market)}</div>
            <div className="mt-1 text-xs text-[var(--muted)]">
              {formatStroops(pos.yes)} YES / {formatStroops(pos.no)} NO
            </div>
          </div>
          <div className="text-right">
            <div className="text-sm font-semibold">{value === null ? '—' : formatStroops(value)}</div>
            <div className="mt-1">
              {win === true && <Badge tone="yes">won</Badge>}
              {win === false && <Badge tone="no">lost</Badge>}
              {win === null && (
                <Badge tone={status === 'Open' ? 'accent' : 'neutral'}>
                  {status === 'Open' ? 'mark-to-market' : status.toLowerCase()}
                </Badge>
              )}
            </div>
          </div>
        </CardBody>
      </Card>
    </Link>
  );
}

/**
 * Perpetual analogue of `PositionRow` above — same shape, backed by the
 * parallel `/perpetuals` endpoint set (see `src/lib/api.ts`'s doc comment
 * on `WatchedPerpetual` for why this is a separate type/row rather than a
 * `market`-shaped union). A perpetual only ever has two states on-chain
 * (`Open`/`Terminated`, no strike/expiry/settle), so unlike a classic
 * market there's no resolved-yes/no outcome — just mark-to-market while
 * open, or the fixed termination payout once closed.
 */
function PerpetualPositionRow({ contractId }: { contractId: string }) {
  const formatStroops = useFormatStroops();
  const { wallet } = useWallet();
  const { data: perpetual } = useQuery({
    queryKey: qk.perpetual.detail(contractId),
    queryFn: () => api.getPerpetual(contractId),
  });
  const { data: state } = useQuery({
    queryKey: qk.perpetual.state(contractId),
    queryFn: () => api.getPerpetualState(contractId),
  });
  const { data: position } = useQuery({
    queryKey: qk.perpetual.position(contractId, wallet?.address),
    queryFn: () => api.getPerpetualPosition(contractId, wallet!.address),
    enabled: !!wallet,
  });
  const { data: price } = useQuery({
    queryKey: qk.perpetual.price(contractId),
    queryFn: () => api.getPerpetualPrice(contractId),
    enabled: state?.status === 'Open',
  });

  if (!perpetual || !state || !position) return null;
  const pos = { yes: BigInt(position.yes), no: BigInt(position.no) };
  if (pos.yes === 0n && pos.no === 0n) return null;

  const isOpen = state.status === 'Open';
  // `Terminated` pays out the exact same 0.5-collateral-per-complementary-
  // pair formula as a classic market's `Cancelled` case (see
  // `PerpetualTradeCard`'s doc comment on `canRedeem`, and
  // `polaris-contracts/README.md`'s "The perpetual contract") —
  // `redeemableValue` only knows the classic-market status union, so
  // `'Cancelled'` is the equivalent case here, not a re-derivation of the
  // same math.
  const redeemable = isOpen ? 0n : redeemableValue('Cancelled', pos);
  const value = isOpen
    ? price
      ? markToMarket(pos, price.yesBps, price.noBps)
      : null
    : redeemable;

  return (
    <Link href={`/perpetual/${contractId}`}>
      <Card className="transition-shadow hover:shadow-md">
        {redeemable > 0n && <RedeemableBanner />}
        <CardBody className="flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold">XLM/USD perpetual</div>
            <div className="mt-1 text-xs text-[var(--muted)]">
              {formatStroops(pos.yes)} YES / {formatStroops(pos.no)} NO
            </div>
          </div>
          <div className="text-right">
            <div className="text-sm font-semibold">{value === null ? '—' : formatStroops(value)}</div>
            <div className="mt-1">
              <Badge tone={isOpen ? 'accent' : 'neutral'}>{isOpen ? 'mark-to-market' : 'terminated'}</Badge>
            </div>
          </div>
        </CardBody>
      </Card>
    </Link>
  );
}

export default function PortfolioPage() {
  const { wallet, connectWallet, connecting, freighterAvailable } = useWallet();
  const { data: markets } = useQuery({ queryKey: qk.markets.list(), queryFn: api.listMarkets });
  const { data: perpetuals } = useQuery({ queryKey: qk.perpetuals.list(), queryFn: api.listPerpetuals });

  if (!wallet) {
    return (
      <div>
        <h1 className="mb-1 text-2xl font-bold">Portfolio</h1>
        <p className="mb-4 text-sm text-[var(--muted)]">Connect your wallet to see your positions.</p>
        <div className="flex flex-wrap items-center gap-3">
          {/* The only Connect action in the page body: the header's account
              controls already offer Freighter and email sign-in, so a second
              full <AuthControls /> here would just duplicate its Connect button.
              Once `wallet` is set the page re-renders into the positions list. */}
          <Button onClick={() => void connectWallet()} disabled={connecting}>
            {connecting ? 'Confirm in Freighter…' : 'Connect Wallet'}
          </Button>
          {freighterAvailable === false && (
            <a
              href="https://freighter.app"
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm underline"
            >
              Install Freighter
            </a>
          )}
        </div>
        <p className="mt-3 text-xs text-[var(--muted)]">
          No wallet extension? You can also sign in with email from the account controls at the top of the
          page.
        </p>
      </div>
    );
  }

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold">Portfolio</h1>
      <p className="mb-6 text-sm text-[var(--muted)]">
        Values are marked at current implied price for open markets, or exact redeemable value once a market
        resolves or is cancelled — see{' '}
        <Link href="/docs" className="underline">
          docs
        </Link>{' '}
        for what this build does and doesn&rsquo;t track.
      </p>
      <div className="space-y-3">
        {/* Each gate fetches only the position; the full row (market, state,
            price) mounts only for markets the wallet actually holds. */}
        {markets?.map((m) => (
          <PositionGate key={m.contractId} contractId={m.contractId} kind="market">
            <PositionRow contractId={m.contractId} />
          </PositionGate>
        ))}
        {perpetuals?.map((p) => (
          <PositionGate key={p.contractId} contractId={p.contractId} kind="perpetual">
            <PerpetualPositionRow contractId={p.contractId} />
          </PositionGate>
        ))}
      </div>
    </div>
  );
}
