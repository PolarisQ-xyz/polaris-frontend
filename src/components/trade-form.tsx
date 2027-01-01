'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AuthControls } from '@/components/auth-controls';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { maxSellable } from '@/lib/amm';
import { api, type WatchedMarket } from '@/lib/api';
import { cn } from '@/lib/cn';
import { breakEvenPercent, rememberForecast, SURE_LEVELS } from '@/lib/forecasts';
import { shortAddress, stroopsToXlm, stroopsToXlmExact } from '@/lib/format';
import { closingTime, sideText } from '@/lib/market-line';
import type { Position } from '@/lib/portfolio';
import { quoteTrade, type Quote, type Side } from '@/lib/quote';
import { useNow } from '@/lib/use-now';
import type { TradeCall, TradeResult, useTrade } from '@/lib/use-trade';
import { useWallet } from '@/lib/wallet-provider';

interface Order {
  mode: 'buy' | 'sell';
  side: Side;
  amount: string;
  quote: Extract<Quote, { ok: true }>;
  /** How sure they said they are, in percent. Only asked when forecasting a market's question. */
  sure: number | null;
  collectFirst?: { call: TradeCall; payout: bigint };
}

const PHASE_LABEL = {
  preparing: 'Preparing…',
  signing: 'Confirm on your device…',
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
  askSure = true,
  collectFirst,
  market,
  initialSide,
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
  /** Off in the embed: browsers keep its storage apart from the main site, so the answer would never reach the track record. */
  askSure?: boolean;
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
  const heldOn = (s: Side) => (position ? (s === 'Yes' ? position.yes : position.no) : 0n);
  /** As much of a side as can be sold in one go, ready for the amount field. */
  const allOf = (s: Side) => stroopsToXlmExact(maxSellable(s, heldOn(s), poolYes, poolNo, feeBps));
  const sellableSide: Side = heldOn('Yes') > 0n ? 'Yes' : 'No';
  /** Null until they pick: nobody should forecast a side we chose for them. */
  const [picked, setSide] = useState<Side | null>(initialMode === 'sell' ? sellableSide : (initialSide ?? null));
  const side = picked ?? 'Yes';
  /** Null until they say: a number we filled in would teach them nothing. */
  const [sure, setSure] = useState<number | null>(null);
  const [amount, setAmount] = useState(() => (initialMode === 'sell' ? allOf(sellableSide) : '10'));
  /**
   * The order on the review step, fixed when the user gets there. Exactly this
   * is sent: prices, positions and winnings keep loading behind it, and none
   * of them may change what someone is about to confirm.
   */
  const [order, setOrder] = useState<Order | null>(null);
  /** The user signed in as part of this trade, so they need telling that nothing has been placed yet. */
  const [cameFromSignIn, setCameFromSignIn] = useState(false);

  const collect = collectFirst?.payout ?? 0n;
  // Prefill with the winnings, but never over something the user has done.
  const touched = useRef(false);
  useEffect(() => {
    if (collect > 0n && !touched.current) {
      touched.current = true;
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
  const held = heldOn(side);
  const funds = wallet && balanceData ? BigInt(balanceData.balanceStroops) : null;
  const balance = funds === null ? null : funds + collect;
  const priced = quoteTrade({ mode, side, amount, poolYes, poolNo, feeBps, balance, held });
  const quote: Quote = priced.ok && !picked ? { ok: false, message: 'Pick a side to see what you could win or lose.', pristine: true } : priced;
  const asksSure = askSure && !!market && mode === 'buy' && !!picked;
  const needsSure = asksSure && sure === null;
  const busy = phase !== null;
  /** How a side is named in a sentence. */
  const name = (s: Side) => (market ? sideText(market.strikePriceCents, s) : s.toUpperCase());
  const closes = market ? closingTime(market.expiry, now) : '';
  /** What `quote.receive` counts when buying. */
  const unitOf = (s: Side) => (market ? 'XLM' : `${name(s)} shares`);

  function edit(change: () => void) {
    clearResult();
    touched.current = true;
    onTouched?.();
    change();
  }

  function switchMode(next: 'buy' | 'sell') {
    edit(() => {
      setMode(next);
      // The side can change below, and an answer about one side says nothing about the other.
      setSure(null);
      if (next === 'buy') return setAmount('10');
      // Open on a side they can actually sell.
      const nextSide = held > 0n ? side : sellableSide;
      setSide(nextSide);
      setAmount(allOf(nextSide));
    });
  }

  function pickSide(next: Side) {
    edit(() => {
      // Being 80% sure of one side says nothing about the other.
      if (next !== picked) setSure(null);
      setSide(next);
      if (mode === 'sell') setAmount(allOf(next));
    });
  }

  /** The order as it would be priced now: whether it still can be sent, never what is sent. */
  const live =
    order &&
    quoteTrade({
      ...order,
      poolYes,
      poolNo,
      feeBps,
      balance: funds === null ? null : funds + (order.collectFirst?.payout ?? 0n),
      held: heldOn(order.side),
    });
  const moved = !!order && !!live?.ok && live.receive < order.quote.atLeast;

  async function submit() {
    if (!order || !live?.ok || moved || !wallet) return;
    const { quote: agreed } = order;
    const text =
      order.mode === 'buy'
        ? market
          ? 'Forecast placed.'
          : `Bought about ${stroopsToXlm(agreed.receive)} ${name(order.side)} shares.`
        : `Sold. About ${stroopsToXlm(agreed.receive)} XLM is back in your balance.`;
    const outcome = await run(wallet, { contractId, fn: order.mode, args: agreed.args }, text, order.collectFirst?.call);
    // An uncertain trade may well have gone through, and then the forecast counts.
    if (outcome && outcome !== 'error' && order.sure !== null) rememberForecast(wallet.address, { contractId, side: order.side, sure: order.sure });
    leaveReview();
    if (outcome === 'success') {
      setSure(null);
      setMode('buy');
      setAmount('10');
      onDone?.();
    }
  }

  function leaveReview() {
    setOrder(null);
    setCameFromSignIn(false);
  }

  /** Moves keyboard and screen-reader users along with the step, instead of dropping them at the top of the page. */
  const step = useRef<HTMLDivElement>(null);
  const stepName = !order ? 'edit' : wallet ? 'review' : 'sign-in';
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

  if (order && !wallet) {
    return framed(
      <div className="space-y-4">
        <div>
          <p className="text-lg font-semibold">Create an account to place this</p>
          <p className="mt-1 text-[var(--muted)]">{stroopsToXlmExact(order.quote.amount)} XLM on {name(order.side)}. We give you free test XLM. Nothing is placed until you confirm.</p>
        </div>
        <AuthControls />
        {!connecting && <BackButton onClick={leaveReview} />}
      </div>,
    );
  }

  if (order && wallet) {
    const { quote: agreed, collectFirst: first } = order;
    const paid = stroopsToXlmExact(agreed.amount);
    const called = name(order.side);
    return framed(
      <div className="space-y-4">
        <div role="status">
          <p className="text-lg font-semibold">
            {busy ? 'Sending it now' : cameFromSignIn ? "You're signed in. Now check it" : 'Check it'}
          </p>
          {cameFromSignIn && !busy && <p className="mt-1 text-[var(--muted)]">Nothing has been placed yet.</p>}
        </div>
        <dl className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
          {order.mode === 'buy' ? (
            <>
              {first && <Row label="First">We collect your {stroopsToXlm(first.payout)} XLM from last round</Row>}
              {order.sure !== null && (
                <Row label="Your forecast">
                  {order.sure}% sure it&rsquo;s {called}
                </Row>
              )}
              <Row label="You pay">{paid} XLM</Row>
              <Row label={market ? `If XLM is ${called} at ${closes}` : 'You get'}>
                {market && 'You get '}about {stroopsToXlm(agreed.receive)} {unitOf(order.side)}
                {market && (
                  <Floor>
                    your {paid} plus {stroopsToXlm(agreed.receive - agreed.amount)}
                  </Floor>
                )}
                <Floor>never less than {stroopsToXlm(agreed.atLeast)}</Floor>
              </Row>
              {market && <Row label="If it isn't">You lose your {paid} XLM</Row>}
            </>
          ) : (
            <>
              <Row label="You get now">
                about {stroopsToXlm(agreed.receive)} XLM
                <Floor>never less than {stroopsToXlm(agreed.atLeast)}</Floor>
              </Row>
              <Row label="You give up">
                {paid} {market ? `XLM if it's ${called}` : called}
              </Row>
            </>
          )}
        </dl>
        {!busy && live && !live.ok && <QuoteProblem quote={live} id={messageId} address={wallet.address} />}
        {!busy && moved && live?.ok && (
          <div role="alert" className="space-y-3 rounded-xl bg-[var(--warn-soft)] px-4 py-3">
            <p>The price moved. This now returns about {stroopsToXlm(live.receive)} {order.mode === 'buy' ? unitOf(order.side) : 'XLM'}.</p>
            <Button type="button" variant="outline" className="w-full" onClick={() => setOrder({ ...order, quote: live })}>
              Use the new numbers
            </Button>
          </div>
        )}
        <ConfirmButton
          // New numbers are a new thing to agree to, so the guard starts over.
          key={agreed.args.min_shares_out ?? agreed.args.min_collateral_out}
          guarded={alwaysConfirm}
          disabled={!live?.ok || moved || busy}
          onClick={() => void submit()}
        >
          {phase ? PHASE_LABEL[phase] : order.mode === 'buy' ? `Confirm and pay ${paid} XLM` : 'Confirm sale'}
        </ConfirmButton>
        {!busy && <BackButton onClick={leaveReview} />}
      </div>,
    );
  }

  const sellLimit = mode === 'sell' ? maxSellable(side, held, poolYes, poolNo, feeBps) : 0n;

  return framed(
    <form
      className="space-y-3 sm:space-y-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!quote.ok || needsSure || busy) return;
        clearResult();
        onTouched?.();
        setCameFromSignIn(!wallet);
        touched.current = true;
        setOrder({ mode, side, amount, quote, sure: asksSure ? sure : null, collectFirst: mode === 'buy' && collect > 0n ? collectFirst : undefined });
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
      <div role="group" aria-label={market ? 'Your call' : 'Side'} className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.25rem),1fr))] gap-2">
        {(market ? (['No', 'Yes'] as const) : (['Yes', 'No'] as const)).map((s) => {
          const own = heldOn(s);
          if (mode === 'sell' && own === 0n) return null;
          const q = mode === 'buy' ? quoteTrade({ mode, side: s, amount, poolYes, poolNo, feeBps, balance: null, held: 0n }) : null;
          return (
            <button
              key={s}
              type="button"
              aria-pressed={picked === s}
              disabled={busy}
              onClick={() => pickSide(s)}
              className={cn(CHOICE, picked === s ? CHOICE_ON : CHOICE_OFF)}
            >
              <span className="block font-semibold first-letter:uppercase">{name(s)}</span>
              <span className="mt-0.5 block text-sm text-[var(--muted)]">
                {mode === 'sell' ? `You hold ${stroopsToXlm(own)}` : q?.ok ? (market ? <Turns from={q.amount} to={q.receive} /> : `${stroopsToXlm(q.receive)} shares`) : '\u00a0'}
              </span>
            </button>
          );
        })}
      </div>

      {asksSure && (
        <fieldset disabled={busy}>
          <legend className="text-sm font-medium">How sure are you?</legend>
          <div className="mt-1.5 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            {SURE_LEVELS.map((level) => (
              <button
                key={level}
                type="button"
                aria-pressed={sure === level}
                onClick={() => edit(() => setSure(level))}
                className={cn(CHOICE, 'min-h-12 px-1 py-1 text-center font-semibold', sure === level ? CHOICE_ON : CHOICE_OFF)}
              >
                {level}%
              </button>
            ))}
          </div>
          <p className="mt-1 text-sm text-[var(--muted)]">50% is a coin flip. 99% means you&rsquo;d be shocked to be wrong.</p>
        </fieldset>
      )}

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
          className="mt-1.5 h-12 text-xl font-semibold sm:text-xl tabular-nums"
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
          once to place this forecast.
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
              If XLM is {name(side)} at {closes}, you get about <b>{stroopsToXlm(quote.receive)} XLM</b> back: your{' '}
              {stroopsToXlmExact(quote.amount)} plus {stroopsToXlm(quote.receive - quote.amount)}. If not, you{' '}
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

      {asksSure && quote.ok && (
        <p aria-live="polite" className="border-l-4 border-[var(--star)] pl-3 text-pretty">
          {priceCheck(breakEvenPercent(quote.amount, quote.receive), sure)}
        </p>
      )}

      <Button type="submit" size="lg" className="w-full" disabled={busy || !quote.ok || needsSure}>
        {phase
          ? PHASE_LABEL[phase]
          : mode === 'sell'
            ? quote.ok
              ? `Sell for about ${stroopsToXlm(quote.receive)} XLM`
              : 'Sell'
            : !picked
              ? 'Pick a side'
              : needsSure
              ? 'Say how sure you are'
              : market
              ? quote.ok
                ? `Forecast with ${stroopsToXlmExact(quote.amount)} XLM`
                : 'Forecast'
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

/** The price read as a chance, next to the student's own: the core idea of the lesson, at the moment it matters. */
function priceCheck(needed: number, sure: number | null): string {
  const base = `At this price you need to be right at least ${needed}% of the time to break even.`;
  if (sure === null) return base;
  return sure >= needed ? `${base} You said ${sure}%, so by your own numbers that’s a good price.` : `${base} You said ${sure}%, so by your own numbers that’s a bad price.`;
}

const CHOICE = 'min-h-16 rounded-xl border px-3 py-2.5 text-left tabular-nums transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]';
const CHOICE_ON = 'border-[var(--accent-ink)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent-ink)]';
const CHOICE_OFF = 'border-[var(--line)] hover:bg-[var(--surface-2)]';

/** "10 → 19.00": the stake is part of what comes back, so both are shown. */
export function Turns({ from, to }: { from: bigint; to: bigint }) {
  return (
    <>
      <span className="sr-only">
        {stroopsToXlmExact(from)} XLM becomes {stroopsToXlm(to)}
      </span>
      <span aria-hidden>
        {stroopsToXlmExact(from)} → {stroopsToXlm(to)}
      </span>
    </>
  );
}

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
