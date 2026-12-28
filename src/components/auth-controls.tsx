'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useWallet } from '@/lib/wallet-provider';
import { useEmailLoginEnabled } from '@/lib/use-public-config';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { shortAddress, stroopsToXlm } from '@/lib/format';

const STEP_LABEL = {
  passkey: 'Confirm with Face ID / Touch ID…',
  finding: 'Finding your account…',
  deploying: 'Setting up your account…',
} as const;

const LINK = 'inline-flex min-h-11 items-center text-xs text-[var(--muted)] underline hover:text-[var(--ink)] sm:min-h-8';

/**
 * Every way in and out of an account. `header` is the compact version for
 * the top bar; `panel` fills the trade form's sign-in step and shows its own
 * errors. Shared because the states are identical and only the layout
 * differs.
 *
 * "Sign in" and "Create account" are separate buttons on purpose: creating
 * registers a new passkey with a new, empty wallet, so sending a returning
 * user there is how they lose sight of their funds.
 */
export function AuthControls({ variant = 'header' }: { variant?: 'header' | 'panel' }) {
  const { wallet, restoring, signingOut, logout } = useWallet();
  const { data: balance } = useQuery({
    queryKey: ['walletBalance', wallet?.address],
    queryFn: () => api.getBalance(wallet!.address),
    enabled: !!wallet,
    refetchInterval: 20_000,
  });

  if (wallet) {
    return (
      <div className="flex items-center gap-2">
        {balance && (
          <span className="whitespace-nowrap font-mono text-xs text-[var(--muted)]">
            {stroopsToXlm(balance.balanceStroops)} XLM
          </span>
        )}
        {/* No room beside the balance on a phone, where the balance matters more. */}
        <span className="hidden rounded-full bg-[var(--surface-2)] px-3 py-1.5 font-mono text-xs sm:inline">
          {shortAddress(wallet.address)}
        </span>
        <button type="button" onClick={() => void logout()} disabled={signingOut} className={cn(LINK, 'whitespace-nowrap')}>
          {signingOut ? 'Signing out…' : 'Sign out'}
        </button>
      </div>
    );
  }
  if (restoring) return <Skeleton className="h-11 w-40 sm:h-8" />;
  return <SignedOut panel={variant === 'panel'} />;
}

function SignedOut({ panel }: { panel: boolean }) {
  const { connecting, step, error, suggestCreate, setupUnfinished, webauthnSupported, signIn, createWallet, startOver, cancelPrompt, codeSentTo } =
    useWallet();
  const emailEnabled = useEmailLoginEnabled();
  const [showEmail, setShowEmail] = useState(false);
  const firstTime = useFirstTimeIntent();

  const align = panel ? 'items-stretch' : 'items-end';
  const buttonSize = panel ? undefined : 'px-3 sm:h-8';
  const errorLine = panel && error && (
    <p role="alert" className="text-xs text-[var(--no)]">
      {error}
    </p>
  );

  if (connecting) {
    return (
      <div className={cn('flex flex-col gap-1', align)}>
        <Button className={buttonSize} disabled aria-live="polite">
          {step ? STEP_LABEL[step] : 'One moment…'}
        </Button>
        {/* Only the prompt can be cancelled. Past that, the account is already being made. */}
        {step === 'passkey' && (
          <button type="button" onClick={cancelPrompt} className={cn(LINK, panel && 'justify-center')}>
            Cancel
          </button>
        )}
      </div>
    );
  }

  if (!webauthnSupported && emailEnabled === false) {
    return (
      <p className={cn('text-xs text-[var(--ink-soft)]', !panel && 'max-w-[260px] text-right')}>
        This browser can&rsquo;t use passkeys, which Polaris needs to sign you in. Open this page in an up-to-date Safari,
        Chrome or Edge.
      </p>
    );
  }

  if (emailEnabled !== false && (showEmail || codeSentTo || !webauthnSupported)) {
    return (
      <div className={cn('flex flex-col gap-1', align)}>
        <EmailForm panel={panel} />
        {webauthnSupported && !codeSentTo && (
          <button type="button" onClick={() => setShowEmail(false)} className={cn(LINK, panel && 'justify-center')}>
            Use a passkey instead
          </button>
        )}
        {errorLine}
      </div>
    );
  }

  const emphasizeCreate = firstTime || suggestCreate;
  return (
    <div className={cn('flex flex-col gap-1', align)}>
      <div className={cn('flex gap-2', panel && 'flex-col')}>
        <Button
          className={cn(buttonSize, emphasizeCreate && 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg)]')}
          onClick={() => void createWallet()}
        >
          {setupUnfinished ? 'Finish setting up' : 'Create account'}
        </Button>
        <Button variant="outline" className={buttonSize} onClick={() => void signIn()}>
          Sign in
        </Button>
      </div>
      {(panel || firstTime) && (
        <p className={cn('text-xs text-[var(--muted)]', !panel && 'max-w-[240px] text-right')}>
          Uses Face ID or Touch ID. No password, no seed phrase, no app to install.
        </p>
      )}
      {setupUnfinished && (
        <button type="button" onClick={startOver} className={cn(LINK, panel && 'justify-center')}>
          Not yours? Start over
        </button>
      )}
      {emailEnabled && (
        <button type="button" onClick={() => setShowEmail(true)} className={cn(LINK, panel && 'justify-center')}>
          or use email
        </button>
      )}
      {errorLine}
    </div>
  );
}

function EmailForm({ panel }: { panel: boolean }) {
  const { codeSentTo, emailBusy, requestEmailCode, verifyEmailCode, resetEmailFlow } = useWallet();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const inputSize = panel ? undefined : 'sm:h-8';

  if (codeSentTo) {
    return (
      <form
        className={cn('flex flex-col gap-1', !panel && 'items-end')}
        onSubmit={(e) => {
          e.preventDefault();
          void verifyEmailCode(code);
        }}
      >
        <p role="status" className="text-xs text-[var(--muted)]">
          We sent a code to {codeSentTo}
        </p>
        <div className="flex items-center gap-2">
          <Input
            autoFocus
            aria-label="6-digit code"
            autoComplete="one-time-code"
            disabled={emailBusy}
            className={cn(inputSize, !panel && 'w-32')}
            placeholder="6-digit code"
            inputMode="numeric"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
          <Button className={cn(!panel && 'sm:h-8')} type="submit" disabled={emailBusy || code.length !== 6}>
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
        autoFocus={!panel}
        type="email"
        aria-label="Email address"
        autoComplete="email"
        disabled={emailBusy}
        className={cn(inputSize, !panel && 'w-44')}
        placeholder="you@email.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <Button className={cn(!panel && 'sm:h-8')} type="submit" disabled={emailBusy || !email.trim()}>
        {emailBusy ? 'Sending…' : 'Send code'}
      </Button>
    </form>
  );
}

/**
 * Landing-page CTAs link to `/trade?new=1`. That can't open the passkey
 * prompt by itself (WebAuthn needs a real tap), so it points out the button
 * a first-time visitor needs instead.
 *
 * Read via window.location (not useSearchParams) so this component doesn't
 * force a Suspense boundary onto every page that renders it, and in an
 * effect because the server can't know the query string: reading it in a
 * state initializer would be a hydration mismatch.
 */
function useFirstTimeIntent(): boolean {
  const [firstTime, setFirstTime] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('new') !== '1') return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFirstTime(true);
    params.delete('new');
    const rest = params.toString();
    window.history.replaceState(null, '', window.location.pathname + (rest ? `?${rest}` : ''));
  }, []);
  return firstTime;
}
