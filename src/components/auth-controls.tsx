'use client';

import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useWallet } from '@/lib/wallet-provider';
import { useEmailLoginEnabled } from '@/lib/use-public-config';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { shortAddress, stroopsToXlm } from '@/lib/format';

const STEP_LABEL = {
  passkey: 'Confirm on your device…',
  finding: 'Finding your account…',
  deploying: 'Setting up your account…',
} as const;

const LINK =
  'inline-flex min-h-11 items-center justify-center text-sm text-[var(--muted)] underline hover:text-[var(--ink)]';

/** The one account button in the top bar. Signed out it opens the ways in; signed in it shows the balance and opens the way out. */
export function AccountMenu() {
  const { wallet, restoring, signingOut, logout, connecting, codeSentTo } = useWallet();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const { data: balance } = useQuery({
    queryKey: ['walletBalance', wallet?.address],
    queryFn: () => api.getBalance(wallet!.address),
    enabled: !!wallet,
    refetchInterval: 20_000,
  });

  // Signing in or out finishes what the menu was opened for.
  const [address, setAddress] = useState(wallet?.address);
  if (address !== wallet?.address) {
    setAddress(wallet?.address);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  if (restoring) return <Skeleton className="h-10 w-24" />;
  const label = wallet
    ? balance
      ? `${stroopsToXlm(balance.balanceStroops)} XLM`
      : 'Account'
    : connecting
      ? 'One moment…'
      : codeSentTo
        ? 'Enter code'
        : 'Sign in';

  return (
    <div ref={root} className="relative">
      <Button
        ref={button}
        variant="outline"
        size="sm"
        className="tabular-nums"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
      >
        {label}
      </Button>
      {open && (
        <div
          role="dialog"
          aria-label={wallet ? 'Account' : 'Sign in'}
          className="absolute right-0 top-full mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-xl"
        >
          {wallet ? (
            <div className="space-y-3">
              <div>
                <p className="text-sm text-[var(--muted)]">Test account</p>
                <p className="font-mono text-sm" title={wallet.address}>
                  {shortAddress(wallet.address)}
                </p>
              </div>
              <Button variant="outline" className="w-full" onClick={() => void logout()} disabled={signingOut}>
                {signingOut ? 'Signing out…' : 'Sign out'}
              </Button>
            </div>
          ) : (
            // The top bar already shows errors under itself.
            <AuthControls hideError />
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Every way into an account.
 *
 * "Sign in" and "Create account" are separate buttons on purpose: creating
 * registers a new passkey with a new, empty wallet, so sending a returning
 * user there is how they lose sight of their funds.
 */
export function AuthControls({ hideError = false }: { hideError?: boolean }) {
  const { connecting, step, error, setupUnfinished, webauthnSupported, signIn, createWallet, startOver, cancelPrompt, codeSentTo } =
    useWallet();
  const emailEnabled = useEmailLoginEnabled();
  const [showEmail, setShowEmail] = useState(false);

  const errorLine = !hideError && error && (
    <p role="alert" className="text-sm text-[var(--no)]">
      {error}
    </p>
  );

  if (connecting) {
    return (
      <div className="flex flex-col gap-1">
        <Button disabled aria-live="polite">
          {step ? STEP_LABEL[step] : 'One moment…'}
        </Button>
        {/* Only the prompt can be cancelled. Past that, the account is already being made. */}
        {step === 'passkey' && (
          <button type="button" onClick={cancelPrompt} className={LINK}>
            Cancel
          </button>
        )}
      </div>
    );
  }

  if (!webauthnSupported && emailEnabled === false) {
    return (
      <p className="text-sm">
        This browser can&rsquo;t use passkeys, which Polaris needs to sign you in. Open this page in an up-to-date Safari,
        Chrome or Edge.
      </p>
    );
  }

  if (emailEnabled !== false && (showEmail || codeSentTo || !webauthnSupported)) {
    return (
      <div className="flex flex-col gap-1">
        <EmailForm />
        {webauthnSupported && !codeSentTo && (
          <button type="button" onClick={() => setShowEmail(false)} className={LINK}>
            Use a passkey instead
          </button>
        )}
        {errorLine}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <Button onClick={() => void createWallet()}>{setupUnfinished ? 'Finish setting up' : 'Create account'}</Button>
      <Button variant="outline" onClick={() => void signIn()}>
        Sign in
      </Button>
      <p className="text-center text-sm text-[var(--muted)]">Uses your fingerprint, face or screen lock. No password.</p>
      {setupUnfinished && (
        <button type="button" onClick={startOver} className={LINK}>
          Not yours? Start over
        </button>
      )}
      {emailEnabled && (
        <button type="button" onClick={() => setShowEmail(true)} className={LINK}>
          Use email instead
        </button>
      )}
      {errorLine}
    </div>
  );
}

function EmailForm() {
  const { codeSentTo, emailBusy, requestEmailCode, verifyEmailCode, resetEmailFlow } = useWallet();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');

  if (codeSentTo) {
    return (
      <form
        className="flex flex-col gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          void verifyEmailCode(code);
        }}
      >
        <p role="status" className="text-sm text-[var(--muted)]">
          We sent a code to {codeSentTo}
        </p>
        <div className="flex items-center gap-2">
          <Input
            autoFocus
            aria-label="6-digit code"
            autoComplete="one-time-code"
            disabled={emailBusy}
            placeholder="6-digit code"
            inputMode="numeric"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
          <Button type="submit" disabled={emailBusy || code.length !== 6}>
            {emailBusy ? 'Checking…' : 'Verify'}
          </Button>
        </div>
        <button
          type="button"
          onClick={() => {
            setCode('');
            resetEmailFlow();
          }}
          className={LINK}
        >
          Use a different email
        </button>
      </form>
    );
  }

  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void requestEmailCode(email.trim());
      }}
    >
      <Input
        autoFocus
        type="email"
        aria-label="Email address"
        autoComplete="email"
        disabled={emailBusy}
        placeholder="you@email.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <Button type="submit" disabled={emailBusy || !email.trim()}>
        {emailBusy ? 'Sending…' : 'Send code'}
      </Button>
    </form>
  );
}
