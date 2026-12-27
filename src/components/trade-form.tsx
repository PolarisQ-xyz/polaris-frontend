'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AuthControls } from '@/components/auth-controls';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { maxSellable } from '@/lib/amm';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { shortAddress, stroopsToXlm, stroopsToXlmExact } from '@/lib/format';
import type { ContractKind } from '@/lib/portfolio-contracts';
import type { Position } from '@/lib/portfolio';
import { quoteTrade, SLIPPAGE_TOLERANCE_BPS, type Quote, type Side } from '@/lib/quote';
import type { TradeCall, TradeResult, useTrade } from '@/lib/use-trade';
import { useWallet } from '@/lib/wallet-provider';

const PHASE_LABEL = {
  preparing: 'Preparing…',
  signing: 'Confirm with Face ID / Touch ID…',
  submitting: 'Sending to the network…',
  refreshing: 'Updating…',
} as const;

/**
 * Buying and selling while a market is open: the one trade form, used by the
 * classic card, the perpetual card and the embed. The three around it differ
 * (what closing means, what they link to), but this part spends money, and
 * three copies of it is how one of them ends up without the balance check.
 */
export function TradeForm({
  kind,
  contractId,
  poolYes,
  poolNo,
  feeBps,
  position,
  trade,
  alwaysConfirm = false,
  collectFirst,
}: {
  kind: ContractKind;
  contractId: string;
  poolYes: bigint;
  poolNo: bigint;
  feeBps: number;
  position: Position | null;
  trade: ReturnType<typeof useTrade>;
  /** Ask for a second, explicit tap even when signed in. Set where the page around this can't be trusted: any site can frame the embed. */
  alwaysConfirm?: boolean;
  /** Winnings from the previous round to collect and stake here. Two contract calls, so two passkey prompts. */
  collectFirst?: { call: TradeCall; payout: bigint };
}) {
  const { wallet, connecting } = useWallet();
  const { run, phase, result, clearResult } = trade;
  const inputId = useId();
  const messageId = useId();

  const [chosenMode, setMode] = useState<'buy' | 'sell'>('buy');
  const [side, setSide] = useState<Side>('Yes');
  const [amount, setAmount] = useState('10');
  const [reviewing, setReviewing] = useState(false);
  /** The user signed in as part of this trade, so they need telling that nothing has been placed yet. */
  const [cameFromSignIn, setCameFromSignIn] = useState(false);

  const collect = collectFirst?.payout ?? 0n;
  // Prefill with the winnings exactly once, so it doesn't fight the user's own edits.
  const prefilled = useRef(false);
  useEffect(() => {
    if (collect > 0n && !prefilled.current) {
      prefilled.current = true;
      setAmount(stroopsToXlmExact(collect));
    }
  }, [collect]);

  const { data: balanceData } = useQuery({
    queryKey: ['walletBalance', wallet?.address],
    queryFn: () => api.getBalance(wallet!.address),
    enabled: !!wallet,
    refetchInterval: 20_000,
  });

  const canSell = !!wallet && !!position && (position.yes > 0n || position.no > 0n);
  const mode = canSell ? chosenMode : 'buy';
  const held = position ? (side === 'Yes' ? position.yes : position.no) : 0n;
  const balance = wallet && balanceData ? BigInt(balanceData.balanceStroops) + collect : null;
  const quote = quoteTrade({ mode, side, amount, poolYes, poolNo, feeBps, balance, held });
  const busy = phase !== null;
  const sideName = side.toUpperCase();
  /** What `quote.receive` counts. */
  const unit = mode === 'buy' && kind === 'perpetual' ? `${sideName} shares` : 'XLM';
  const verb = mode === 'buy' ? 'Buy' : 'Sell';

  function edit(change: () => void) {
    clearResult();
    change();
  }

  function switchMode(next: 'buy' | 'sell') {
    edit(() => {
      setMode(next);
      if (next === 'buy') return setAmount('10');
      // Open on a side they can actually sell.
      const nextSide = held > 0n ? side : position!.yes > 0n ? 'Yes' : 'No';
      setSide(nextSide);
      setAmount('');
    });
  }

  function pickSide(next: Side) {
    edit(() => {
      setSide(next);
      if (mode === 'sell') setAmount('');
    });
  }

  /** What was sent. Shown until it's done, because the live quote moves as soon as the trade lands. */
  const [sent, setSent] = useState<Quote | null>(null);

  async function submit() {
    if (!quote.ok || !wallet) return;
    const text =
      mode === 'buy'
        ? kind === 'market'
          ? `Bet placed. You get about ${stroopsToXlm(quote.receive)} XLM if ${sideName} wins.`
          : `Bought about ${stroopsToXlm(quote.receive)} ${sideName} shares.`
        : `Sold. About ${stroopsToXlm(quote.receive)} XLM is back in your balance.`;
    setSent(quote);
    const ok = await run(
      wallet,
      { contractId, fn: mode, args: quote.args },
      text,
      mode === 'buy' && collect > 0n ? collectFirst!.call : undefined,
    );
    setSent(null);
    setReviewing(false);
    setCameFromSignIn(false);
    if (ok) {
      setMode('buy');
      setAmount('10');
    }
  }

  if (reviewing && !wallet) {
    return (
      <div className="space-y-3">
        <p className="text-sm font-semibold">
          {verb} {sideName} with {amount} XLM
        </p>
        <p className="text-sm text-[var(--muted)]">
          First, sign in or create a free account. You&rsquo;ll review this before anything is placed.
        </p>
        <AuthControls variant="panel" />
        {!connecting && <BackButton onClick={() => setReviewing(false)} />}
      </div>
    );
  }

  if (reviewing && wallet) {
    const shown = sent ?? quote;
    return (
      <div className="space-y-3">
        <div role="status">
          <p className="text-sm font-semibold">
            {busy ? 'Your trade:' : cameFromSignIn ? "You're signed in. Now confirm:" : 'Check and confirm:'}
          </p>
          {cameFromSignIn && !busy && <p className="text-xs text-[var(--muted)]">Nothing has been placed yet.</p>}
        </div>
        <dl className="space-y-1.5 rounded-lg bg-[var(--surface-2)] px-3 py-2.5 text-sm">
          <Row label={mode === 'buy' ? 'Buying' : 'Selling'}>
            <span className={side === 'Yes' ? 'text-[var(--yes)]' : 'text-[var(--no)]'}>{sideName}</span>
          </Row>
          <Row label={mode === 'buy' ? 'You pay' : 'Shares'}>
            {shown.ok ? stroopsToXlmExact(shown.amount) : amount} {mode === 'buy' ? 'XLM' : sideName}
          </Row>
          {shown.ok && (
            <>
              <Row label={mode === 'sell' ? 'You receive' : kind === 'market' ? `If ${sideName} wins` : 'You get'}>
                ≈ {stroopsToXlm(shown.receive)} {unit}
              </Row>
              <Row label="At least">
                {stroopsToXlm(shown.atLeast)} {unit}
              </Row>
            </>
          )}
        </dl>
        {!shown.ok && <QuoteProblem quote={shown} id={messageId} address={wallet.address} />}
        <ConfirmButton
          guarded={alwaysConfirm}
          variant={side === 'Yes' ? 'yes' : 'no'}
          disabled={!quote.ok || busy}
          onClick={() => void submit()}
        >
          {phase ? PHASE_LABEL[phase] : `Confirm: ${verb.toLowerCase()} ${sideName}`}
        </ConfirmButton>
        {!busy && (
          <BackButton
            onClick={() => {
              setReviewing(false);
              setCameFromSignIn(false);
            }}
          />
        )}
      </div>
    );
  }

  const sellLimit = mode === 'sell' ? maxSellable(side, held, poolYes, poolNo, feeBps) : 0n;

  return (
    <form
      className="space-y-3"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!quote.ok || busy) return;
        if (!wallet || alwaysConfirm) {
          clearResult();
          setCameFromSignIn(!wallet);
          setReviewing(true);
        } else void submit();
      }}
    >
      {canSell && (
        <div role="group" aria-label="Buy or sell" className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--surface-2)] p-1">
          {(['buy', 'sell'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              disabled={busy}
              onClick={() => switchMode(m)}
              className={cn(
                'h-11 rounded-md text-sm font-semibold',
                mode === m ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm' : 'text-[var(--muted)]',
              )}
            >
              {m === 'buy' ? 'Buy' : 'Sell'}
            </button>
          ))}
        </div>
      )}

      <div role="group" aria-label="Side" className="grid grid-cols-2 gap-2">
        {(['Yes', 'No'] as const).map((s) => (
          <Button
            key={s}
            type="button"
            variant={side === s ? (s === 'Yes' ? 'yes' : 'no') : 'outline'}
            aria-pressed={side === s}
            disabled={busy || (mode === 'sell' && position![s === 'Yes' ? 'yes' : 'no'] === 0n)}
            onClick={() => pickSide(s)}
          >
            {s.toUpperCase()}
          </Button>
        ))}
      </div>

      <div>
        <div className="flex items-end justify-between">
          <label htmlFor={inputId} className="text-xs font-medium text-[var(--muted)]">
            {mode === 'buy' ? 'Amount (XLM)' : `${sideName} shares to sell`}
          </label>
          {mode === 'sell' ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => edit(() => setAmount(stroopsToXlmExact(sellLimit)))}
              className="-my-2 inline-flex min-h-11 items-center px-1 text-xs font-semibold text-[var(--accent-ink)] underline"
            >
              Sell max
            </button>
          ) : (
            balance !== null && <span className="text-xs text-[var(--muted)]">{stroopsToXlm(balance)} available</span>
          )}
        </div>
        <Input
          id={inputId}
          className="mt-1"
          value={amount}
          disabled={busy}
          onChange={(e) => edit(() => setAmount(e.target.value))}
          inputMode="decimal"
          autoComplete="off"
          aria-invalid={!quote.ok && !quote.pristine}
          aria-describedby={messageId}
        />
        {mode === 'sell' && sellLimit < held && (
          <p className="mt-1 text-xs text-[var(--muted)]">
            This market can take {stroopsToXlm(sellLimit)} of your {stroopsToXlm(held)} shares at once. You can sell the
            rest afterwards.
          </p>
        )}
      </div>

      {mode === 'buy' && collect > 0n && (
        <p className="text-xs text-[var(--muted)]">
          Uses your {stroopsToXlm(collect)} XLM winnings from last round. You&rsquo;ll confirm twice: once to collect them,
          once to place this bet.
        </p>
      )}

      {quote.ok ? (
        <div id={messageId} aria-live="polite" className="rounded-lg bg-[var(--surface-2)] px-3 py-2.5 text-sm">
          {mode === 'sell' ? (
            <>
              You receive about <span className="font-semibold">{stroopsToXlm(quote.receive)} XLM</span>
              <span className="block text-xs text-[var(--muted)]">
                At least {stroopsToXlm(quote.atLeast)} XLM, or the sale doesn&rsquo;t happen
              </span>
            </>
          ) : kind === 'market' ? (
            <>
              You get about <span className="font-semibold">{stroopsToXlm(quote.receive)} XLM</span> if {sideName} wins
            </>
          ) : (
            <>
              You get about{' '}
              <span className="font-semibold">
                {stroopsToXlm(quote.receive)} {sideName} shares
              </span>
            </>
          )}
        </div>
      ) : (
        <QuoteProblem quote={quote} id={messageId} address={wallet?.address} />
      )}

      <Button type="submit" className="w-full" variant={side === 'Yes' ? 'yes' : 'no'} disabled={busy || !quote.ok}>
        {phase ? PHASE_LABEL[phase] : `${verb} ${sideName}`}
      </Button>
      {mode === 'buy' && !result && (
        <p className="text-center text-xs text-[var(--muted)]">
          {kind === 'market' ? 'You can sell any time before the market closes.' : 'You can sell any time.'} Quotes allow{' '}
          {SLIPPAGE_TOLERANCE_BPS / 100}% price movement.
        </p>
      )}
    </form>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-[var(--muted)]">{label}</dt>
      <dd className="text-right font-semibold">{children}</dd>
    </div>
  );
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <Button type="button" variant="ghost" className="w-full" onClick={onClick}>
      Back
    </Button>
  );
}

/** `guarded` ignores taps for a moment after appearing, so a hostile page can't bait a double-click whose second half lands here. */
function ConfirmButton({ guarded, disabled, ...props }: { guarded: boolean } & React.ComponentProps<typeof Button>) {
  const [armed, setArmed] = useState(!guarded);
  useEffect(() => {
    if (armed) return;
    const timer = setTimeout(() => setArmed(true), 700);
    return () => clearTimeout(timer);
  }, [armed]);
  return <Button type="button" className="w-full" disabled={disabled || !armed} {...props} />;
}

function QuoteProblem({
  quote,
  id,
  address,
}: {
  quote: { message: string; pristine?: boolean; shortOfXlm?: boolean };
  id: string;
  address?: string;
}) {
  return (
    <div
      id={id}
      aria-live="polite"
      className={cn(
        'rounded-lg bg-[var(--surface-2)] px-3 py-2.5 text-sm',
        quote.pristine ? 'text-[var(--muted)]' : 'text-[var(--no)]',
      )}
    >
      {quote.message}
      {quote.shortOfXlm && address && <FaucetButton address={address} />}
    </div>
  );
}

/** Funding a new account is best-effort when it's created. This is the way out if that failed. */
function FaucetButton({ address }: { address: string }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<'idle' | 'busy' | 'none' | 'failed'>('idle');
  if (status === 'none') {
    return <span className="block text-xs text-[var(--muted)]">This account has already had its free test XLM.</span>;
  }
  return (
    <button
      type="button"
      disabled={status === 'busy'}
      className="block min-h-11 text-xs font-semibold text-[var(--accent-ink)] underline"
      onClick={async () => {
        setStatus('busy');
        try {
          const { funded } = await api.faucet(address);
          setStatus(funded ? 'idle' : 'none');
          await queryClient.invalidateQueries({ queryKey: ['walletBalance', address] });
        } catch {
          setStatus('failed');
        }
      }}
    >
      {status === 'busy' ? 'Getting test XLM…' : status === 'failed' ? "That didn't work. Try again" : 'Get free test XLM'}
    </button>
  );
}

/** One line for how the last trade went. Always mounted, so screen readers announce it when it fills in. */
export function TradeStatus({ result }: { result: TradeResult | null }) {
  return (
    <div aria-live="polite" className={cn('text-sm', result && 'mt-3')}>
      {result && (
        <p
          className={
            result.tone === 'success'
              ? 'text-[var(--yes)]'
              : result.tone === 'uncertain'
                ? 'text-[var(--warn)]'
                : 'text-[var(--no)]'
          }
        >
          {result.text}
          {result.tone === 'success' && (
            <span className="block text-xs text-[var(--muted)]">Ref {shortAddress(result.txHash)}</span>
          )}
        </p>
      )}
    </div>
  );
}
