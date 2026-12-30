'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AuthControls } from '@/components/auth-controls';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { maxSellable } from '@/lib/amm';
import { api, type WatchedMarket } from '@/lib/api';
import { cn } from '@/lib/cn';
import { shortAddress, stroopsToXlm, stroopsToXlmExact } from '@/lib/format';
import { closingTime, sideText } from '@/lib/market-line';
import type { Position } from '@/lib/portfolio';
import { quoteTrade, type Quote, type Side } from '@/lib/quote';
import { useNow } from '@/lib/use-now';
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
  contractId,
  poolYes,
  poolNo,
  feeBps,
  position,
  trade,
  alwaysConfirm = false,
  collectFirst,
  market,
  initialSide = 'Yes',
  initialMode = 'buy',
  onTouched,
  onDone,
  onCancel,
}: {
  contractId: string;
  poolYes: bigint;
  poolNo: bigint;
  feeBps: number;
  position: Position | null;
  trade: ReturnType<typeof useTrade>;
  /** Ignore taps on the confirm button for a moment. Set where the page around this can't be trusted: any site can frame the embed. */
  alwaysConfirm?: boolean;
  /** Winnings from the previous round to collect and stake here. Two contract calls, so two passkey prompts. */
  collectFirst?: { call: TradeCall; payout: bigint };
  /** What a classic market asks, so the choices can be named. A perpetual has no question, only YES and NO. */
  market?: Pick<WatchedMarket, 'strikePriceCents' | 'expiry'>;
  initialSide?: Side;
  initialMode?: 'buy' | 'sell';
  /** The user has started on a trade, so the page must not replace this form under them. */
  onTouched?: () => void;
  onDone?: () => void;
  /** Leaves the form for whatever it replaced. */
  onCancel?: () => void;
}) {
  const { wallet, connecting } = useWallet();
  const { run, phase, result, clearResult } = trade;
  const now = useNow();
  const inputId = useId();
  const messageId = useId();

  const [chosenMode, setMode] = useState<'buy' | 'sell'>(initialMode);
  const [side, setSide] = useState<Side>(() =>
    initialMode === 'sell' && position ? (position.yes > 0n ? 'Yes' : 'No') : initialSide,
  );
  const [amount, setAmount] = useState(initialMode === 'sell' ? '' : '10');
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
  /** What was sent. Shown until it's done, because the live quote and position move as soon as the trade lands. */
  const [sent, setSent] = useState<{ quote: Quote; mode: 'buy' | 'sell' } | null>(null);
  const mode = sent?.mode ?? (canSell ? chosenMode : 'buy');
  const held = position ? (side === 'Yes' ? position.yes : position.no) : 0n;
  const balance = wallet && balanceData ? BigInt(balanceData.balanceStroops) + collect : null;
  const quote = quoteTrade({ mode, side, amount, poolYes, poolNo, feeBps, balance, held });
  const busy = phase !== null;
  /** How a side is named in a sentence. */
  const name = (s: Side) => (market ? sideText(market.strikePriceCents, s) : s.toUpperCase());
  const closes = market ? closingTime(market.expiry, now) : '';
  /** What `quote.receive` counts when buying. */
  const unit = market ? 'XLM' : `${name(side)} shares`;

  function edit(change: () => void) {
    clearResult();
    onTouched?.();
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

  async function submit() {
    if (!quote.ok || !wallet) return;
    const text =
      mode === 'buy'
        ? market
          ? 'Bet placed.'
          : `Bought about ${stroopsToXlm(quote.receive)} ${name(side)} shares.`
        : `Sold. About ${stroopsToXlm(quote.receive)} XLM is back in your balance.`;
    setSent({ quote, mode });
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
      onDone?.();
    }
  }

  /** Moves keyboard and screen-reader users along with the step, instead of dropping them at the top of the page. */
  const step = useRef<HTMLDivElement>(null);
  const stepName = !reviewing ? 'edit' : wallet ? 'review' : 'sign-in';
  const lastStep = useRef(stepName);
  useEffect(() => {
    if (lastStep.current !== stepName) step.current?.focus();
    lastStep.current = stepName;
  }, [stepName]);
  const framed = (children: React.ReactNode) => (
    <div ref={step} tabIndex={-1} className="outline-none">
      {children}
    </div>
  );

  if (reviewing && !wallet) {
    return framed(
      <div className="space-y-4">
        <div>
          <p className="text-lg font-semibold">Sign in to place this</p>
          <p className="mt-1 text-[var(--muted)]">It&rsquo;s free. You&rsquo;ll check everything once more before anything is placed.</p>
        </div>
        <AuthControls />
        {!connecting && <BackButton onClick={() => setReviewing(false)} />}
      </div>,
    );
  }

  if (reviewing && wallet) {
    const shown = sent?.quote ?? quote;
    const paid = shown.ok ? stroopsToXlmExact(shown.amount) : amount;
    return framed(
      <div className="space-y-4">
        <div role="status">
          <p className="text-lg font-semibold">
            {busy ? 'Sending it now' : cameFromSignIn ? "You're signed in. Now check it" : 'Check it'}
          </p>
          {cameFromSignIn && !busy && <p className="mt-1 text-[var(--muted)]">Nothing has been placed yet.</p>}
        </div>
        <dl className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
          {mode === 'buy' ? (
            <>
              <Row label="You pay">{paid} XLM</Row>
              {shown.ok && (
                <Row label={market ? `If XLM is ${name(side)} at ${closes}` : 'You get'}>
                  {market && 'You get '}about {stroopsToXlm(shown.receive)} {unit}
                  <Floor>never less than {stroopsToXlm(shown.atLeast)}</Floor>
                </Row>
              )}
              {market && <Row label="If it isn't">You lose your {paid} XLM</Row>}
            </>
          ) : (
            <>
              {shown.ok && (
                <Row label="You get now">
                  about {stroopsToXlm(shown.receive)} XLM
                  <Floor>never less than {stroopsToXlm(shown.atLeast)}</Floor>
                </Row>
              )}
              <Row label="You give up">
                {paid} {market ? `XLM if it's ${name(side)}` : name(side)}
              </Row>
            </>
          )}
        </dl>
        {!shown.ok && <QuoteProblem quote={shown} id={messageId} address={wallet.address} />}
        <ConfirmButton guarded={alwaysConfirm} disabled={!quote.ok || busy} onClick={() => void submit()}>
          {phase ? PHASE_LABEL[phase] : mode === 'buy' ? `Confirm and pay ${paid} XLM` : 'Confirm sale'}
        </ConfirmButton>
        {!busy && (
          <BackButton
            onClick={() => {
              setReviewing(false);
              setCameFromSignIn(false);
            }}
          />
        )}
      </div>,
    );
  }

  const sellLimit = mode === 'sell' ? maxSellable(side, held, poolYes, poolNo, feeBps) : 0n;

  return framed(
    <form
      className="space-y-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!quote.ok || busy) return;
        clearResult();
        onTouched?.();
        setCameFromSignIn(!wallet);
        setReviewing(true);
      }}
    >
      {/* With somewhere to go back to, buying or selling was already chosen there. */}
      {canSell && !onCancel && (
        <div role="group" aria-label="Buy or sell" className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--surface-2)] p-1">
          {(['buy', 'sell'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              disabled={busy}
              onClick={() => switchMode(m)}
              className={cn(
                'h-11 rounded-lg font-semibold',
                mode === m ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm' : 'text-[var(--muted)]',
              )}
            >
              {m === 'buy' ? 'Buy' : 'Sell'}
            </button>
          ))}
        </div>
      )}

      {/* Below on the left and above on the right, like the line drawn over them. */}
      <div role="group" aria-label={market ? 'Your call' : 'Side'} className="grid auto-cols-fr grid-flow-col gap-2">
        {(market ? (['No', 'Yes'] as const) : (['Yes', 'No'] as const)).map((s) => {
          const own = position ? (s === 'Yes' ? position.yes : position.no) : 0n;
          if (mode === 'sell' && own === 0n) return null;
          const q = mode === 'buy' ? quoteTrade({ mode, side: s, amount, poolYes, poolNo, feeBps, balance: null, held: 0n }) : null;
          return (
            <button
              key={s}
              type="button"
              aria-pressed={side === s}
              disabled={busy}
              onClick={() => pickSide(s)}
              className={cn(CHOICE, side === s ? CHOICE_ON : CHOICE_OFF)}
            >
              <span className="block font-semibold first-letter:uppercase">{name(s)}</span>
              <span className="mt-0.5 block text-sm text-[var(--muted)]">
                {mode === 'sell' ? `You hold ${stroopsToXlm(own)}` : q?.ok ? `Pays ${stroopsToXlm(q.receive)}` : '\u00a0'}
              </span>
            </button>
          );
        })}
      </div>

      <div>
        <div className="flex items-end justify-between">
          <label htmlFor={inputId} className="text-sm font-medium">
            {mode === 'buy' ? 'You pay (XLM)' : `How much of your ${stroopsToXlm(held)} to sell`}
          </label>
          {mode === 'sell' ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => edit(() => setAmount(stroopsToXlmExact(sellLimit)))}
              className="-my-2 inline-flex min-h-11 items-center px-1 text-sm font-semibold text-[var(--accent-ink)] underline"
            >
              Sell max
            </button>
          ) : (
            balance !== null && <span className="text-sm text-[var(--muted)]">{stroopsToXlm(balance)} available</span>
          )}
        </div>
        <Input
          id={inputId}
          className="mt-1.5 h-14 text-xl font-semibold tabular-nums"
          value={amount}
          disabled={busy}
          onChange={(e) => edit(() => setAmount(e.target.value))}
          inputMode="decimal"
          autoComplete="off"
          aria-invalid={!quote.ok && !quote.pristine}
          aria-describedby={messageId}
        />
        {mode === 'sell' && sellLimit < held && (
          <p className="mt-1 text-sm text-[var(--muted)]">
            You can sell {stroopsToXlm(sellLimit)} at once. The rest can be sold afterwards.
          </p>
        )}
      </div>

      {mode === 'buy' && collect > 0n && (
        <p className="text-sm text-[var(--muted)]">
          Uses your {stroopsToXlm(collect)} XLM winnings from last round. You&rsquo;ll confirm twice: once to collect them,
          once to place this bet.
        </p>
      )}

      {quote.ok ? (
        <p id={messageId} aria-live="polite" className="text-pretty text-lg leading-snug">
          {mode === 'sell' ? (
            <>
              You get about <b>{stroopsToXlm(quote.receive)} XLM</b> now
              {market && (
                <>
                  {' '}
                  and give up {stroopsToXlm(quote.amount)} XLM if it&rsquo;s {name(side)} at {closes}
                </>
              )}
              .
            </>
          ) : market ? (
            <>
              If XLM is {name(side)} at {closes}, you get about <b>{stroopsToXlm(quote.receive)} XLM</b>. If not, you{' '}
              <b>lose your {stroopsToXlmExact(quote.amount)} XLM</b>.
            </>
          ) : (
            <>
              You get about{' '}
              <b>
                {stroopsToXlm(quote.receive)} {name(side)} shares
              </b>
              .
            </>
          )}
        </p>
      ) : (
        <QuoteProblem quote={quote} id={messageId} address={wallet?.address} />
      )}

      <Button type="submit" size="lg" className="w-full" disabled={busy || !quote.ok}>
        {phase
          ? PHASE_LABEL[phase]
          : mode === 'sell'
            ? 'Sell'
            : market
              ? quote.ok
                ? `Bet ${stroopsToXlmExact(quote.amount)} XLM`
                : 'Bet'
              : `Buy ${name(side)}`}
      </Button>
      {onCancel && !busy && <BackButton onClick={onCancel} />}
      {mode === 'buy' && !result && !onCancel && (
        <p className="text-center text-sm text-[var(--muted)]">
          {market ? 'Changed your mind? You can sell until it closes.' : 'You can sell any time.'}
        </p>
      )}
    </form>,
  );
}

const CHOICE = 'min-h-16 rounded-xl border px-3 py-2.5 text-left tabular-nums transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]';
const CHOICE_ON = 'border-[var(--accent-ink)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent-ink)]';
const CHOICE_OFF = 'border-[var(--line)] hover:bg-[var(--surface-2)]';

function Floor({ children }: { children: React.ReactNode }) {
  return <span className="block text-sm font-normal text-[var(--muted)]">{children}</span>;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-3">
      <dt className="text-[var(--muted)]">{label}</dt>
      <dd className="text-right font-semibold tabular-nums">{children}</dd>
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
        'rounded-xl bg-[var(--surface-2)] px-3 py-2.5',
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
      className="block min-h-11 font-semibold text-[var(--accent-ink)] underline"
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
export function TradeStatus({ result, className = 'mt-3' }: { result: TradeResult | null; className?: string }) {
  return (
    <div aria-live="polite" className={cn(result && className)}>
      {result && (
        <p
          className={cn(
            'rounded-xl px-4 py-3',
            result.tone === 'success'
              ? 'bg-[var(--yes-soft)] font-semibold text-[var(--yes)]'
              : result.tone === 'uncertain'
                ? 'bg-[var(--warn-soft)] text-[var(--warn)]'
                : 'bg-[var(--no-soft)] text-[var(--no)]',
          )}
        >
          {result.text}
          {result.tone === 'success' && (
            <span className="block text-sm font-normal text-[var(--muted)]">Ref {shortAddress(result.txHash)}</span>
          )}
        </p>
      )}
    </div>
  );
}
