'use client';

import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useWallet } from '@/lib/wallet-provider';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { shortAddress } from '@/lib/format';
import { useFormatStroops } from '@/lib/display-currency';
import { qk } from '@/lib/query-keys';

/** Backend rate-limits OTP requests; keep the resend link disabled for this long after each successful send so the user isn't just bouncing off that limit. */
const RESEND_COOLDOWN_SECS = 30;

const inputClass =
  'h-8 rounded-md border border-[var(--line)] bg-transparent px-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--faint)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]';
const linkClass = 'text-[11px] text-[var(--muted)] underline-offset-2 hover:underline';

/**
 * Header sign-in control. Every auth state (wallet, Freighter availability,
 * the email step and its busy flag) lives in `WalletProvider`; this
 * component only keeps what's local to the form: the typed email and code,
 * whether the email form is showing, and the resend cooldown.
 */
export function AuthControls({ compact = false }: { compact?: boolean }) {
  const formatStroops = useFormatStroops();
  const {
    wallet,
    connecting,
    error,
    freighterAvailable,
    connectWallet,
    emailStep,
    emailBusy,
    requestEmailCode,
    verifyEmailCode,
    resetEmailFlow,
    logout,
  } = useWallet();

  const [showEmail, setShowEmail] = useState(false);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [firstTimeIntent, setFirstTimeIntent] = useState(false);
  const cooldownTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const btnSize = compact ? 'sm' : 'md';

  // `?new=1` (from the landing CTA) highlights Connect once, then is removed
  // from the URL so a reload or shared link doesn't keep the nudge.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('new') !== '1') return;
    setFirstTimeIntent(true);
    url.searchParams.delete('new');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  }, []);

  useEffect(() => {
    return () => {
      if (cooldownTimer.current) clearInterval(cooldownTimer.current);
    };
  }, []);

  const { data: balance } = useQuery({
    queryKey: qk.wallet.balance(wallet?.address),
    queryFn: () => api.getBalance(wallet!.address),
    enabled: !!wallet,
    refetchInterval: 20_000,
  });

  function startCooldown() {
    if (cooldownTimer.current) clearInterval(cooldownTimer.current);
    setCooldown(RESEND_COOLDOWN_SECS);
    cooldownTimer.current = setInterval(() => {
      setCooldown((s) => {
        if (s <= 1) {
          if (cooldownTimer.current) clearInterval(cooldownTimer.current);
          cooldownTimer.current = null;
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  }

  async function sendCode() {
    if (await requestEmailCode(email)) startCooldown();
  }

  function useDifferentEmail() {
    if (cooldownTimer.current) clearInterval(cooldownTimer.current);
    cooldownTimer.current = null;
    setCooldown(0);
    setCode('');
    resetEmailFlow();
  }

  if (wallet) {
    return (
      <div className="flex items-center gap-2">
        {balance && (
          <span className="rounded-full bg-[var(--surface-2)] px-2.5 py-1 font-mono text-xs text-[var(--muted)]">
            {formatStroops(balance.balanceStroops)}
          </span>
        )}
        <span className="rounded-full bg-[var(--surface-2)] px-3 py-1.5 font-mono text-xs" title={wallet.address}>
          {shortAddress(wallet.address)}
        </span>
        <Button size={btnSize} variant="outline" type="button" onClick={() => void logout()}>
          Sign out
        </Button>
        {error && <p className="text-[11px] text-[var(--no)]">{error}</p>}
      </div>
    );
  }

  if (emailStep === 'code-sent') {
    return (
      <form
        className="flex flex-col items-end gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          void verifyEmailCode(email, code);
        }}
      >
        <p className="text-[11px] text-[var(--muted)]">
          We sent a code to <span className="font-mono">{email || 'your email'}</span>
        </p>
        <div className="flex items-center gap-2">
          <input
            autoFocus
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            disabled={emailBusy}
            className={`${inputClass} w-28 font-mono tracking-widest disabled:opacity-60`}
            placeholder="6-digit code"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          />
          <Button size={btnSize} type="submit" disabled={emailBusy || code.length !== 6}>
            {emailBusy ? 'Verifying…' : 'Verify'}
          </Button>
        </div>
        {error && <p className="text-[11px] text-[var(--no)]">{error}</p>}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void sendCode()}
            disabled={emailBusy || cooldown > 0 || !email}
            className={`${linkClass} disabled:no-underline disabled:opacity-50`}
          >
            {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
          </button>
          <button type="button" onClick={useDifferentEmail} className={linkClass}>
            Use a different email
          </button>
        </div>
      </form>
    );
  }

  // No Freighter extension: email is the only way in, so show it directly.
  if (showEmail || freighterAvailable === false) {
    return (
      <form
        className="flex flex-col items-end gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          void sendCode();
        }}
      >
        <div className="flex items-center gap-2">
          <input
            autoFocus
            type="email"
            autoComplete="email"
            disabled={emailBusy}
            className={`${inputClass} w-36 disabled:opacity-60`}
            placeholder="you@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Button size={btnSize} type="submit" disabled={emailBusy || !email}>
            {emailBusy ? 'Sending…' : 'Send code'}
          </Button>
        </div>
        {error && <p className="text-[11px] text-[var(--no)]">{error}</p>}
        {freighterAvailable === false ? (
          <a href="https://freighter.app" target="_blank" rel="noopener noreferrer" className={linkClass}>
            Don&rsquo;t have Freighter? Install it →
          </a>
        ) : (
          <button type="button" onClick={() => setShowEmail(false)} className={linkClass}>
            Use a wallet instead
          </button>
        )}
      </form>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        size={btnSize}
        type="button"
        onClick={() => void connectWallet()}
        disabled={connecting}
        className={firstTimeIntent && !connecting ? 'animate-pulse' : undefined}
      >
        {connecting ? (
          'Confirm in Freighter…'
        ) : compact ? (
          'Connect Wallet'
        ) : (
          <>
            <span className="sm:hidden">Connect</span>
            <span className="hidden sm:inline">Connect Wallet</span>
          </>
        )}
      </Button>
      {error && <p className="text-[11px] text-[var(--no)]">{error}</p>}
      {firstTimeIntent && (
        <p className="max-w-[220px] text-right text-[11px] text-[var(--muted)]">
          Connects Freighter — sign every trade yourself, no custodial account.
        </p>
      )}
      <button type="button" onClick={() => setShowEmail(true)} className={linkClass}>
        or use email
      </button>
    </div>
  );
}
