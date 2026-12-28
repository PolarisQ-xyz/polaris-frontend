'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createPasskeyWallet,
  discardPendingPasskey,
  signInWithPasskey,
  WalletSetupUnfinishedError,
  WalletSignInError,
  type WalletStep,
} from './passkey-wallet';
import {
  clearActiveWallet,
  isEmailSignOutPending,
  loadActiveWallet,
  loadPendingPasskey,
  setEmailSignOutPending,
  type StoredWallet,
} from './wallet-storage';
import { humanizeWebAuthnError } from './webauthn';
import { api, ApiError } from './api';
import { messageFromApiError } from './user-messages';

interface WalletContextValue {
  wallet: StoredWallet | null;
  /** Still working out whether someone is signed in. Show a placeholder, not "Sign in". */
  restoring: boolean;
  /** Which passkey flow is running, if any. */
  connecting: 'create' | 'sign-in' | null;
  /** Which step of it is in flight — lets the UI narrate the wait instead of showing one opaque spinner. */
  step: WalletStep | null;
  error: string | null;
  /** The last attempt suggests this person should create an account (no match for their passkey) or finish creating one. */
  suggestCreate: boolean;
  /** A passkey was registered but its wallet isn't deployed yet; `createWallet` finishes it with that same passkey. */
  setupUnfinished: boolean;
  /** False in a browser/webview with no WebAuthn API at all. */
  webauthnSupported: boolean;

  /** Sign in with an existing passkey. Never registers one. Resolves to `null` on failure, with `error` set. */
  signIn: () => Promise<StoredWallet | null>;
  /** Make a new account, or finish an interrupted one. */
  createWallet: () => Promise<StoredWallet | null>;
  /** Forget the unfinished account, to make a new one instead. */
  startOver: () => void;
  /** Aborts an in-flight passkey prompt. No effect once the on-chain part has started. */
  cancelPrompt: () => void;

  // Email fallback — see `EmailAuthService`'s doc comment in polaris-oracle
  // for why this exists (browsers/webviews with no usable WebAuthn).
  /** The address a code was sent to, or `null` before one has been. */
  codeSentTo: string | null;
  emailBusy: boolean;
  requestEmailCode: (email: string) => Promise<boolean>;
  verifyEmailCode: (code: string) => Promise<StoredWallet | null>;
  resetEmailFlow: () => void;

  signingOut: boolean;
  logout: () => Promise<void>;
  /** The backend says the email session is over. */
  expireSession: () => void;
}

const WalletContext = createContext<WalletContextValue | null>(null);

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [wallet, setWallet] = useState<StoredWallet | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [connecting, setConnecting] = useState<'create' | 'sign-in' | null>(null);
  const [step, setStep] = useState<WalletStep | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [suggestCreate, setSuggestCreate] = useState(false);
  const [setupUnfinished, setSetupUnfinished] = useState(false);
  const [webauthnSupported, setWebauthnSupported] = useState(true);
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [emailBusy, setEmailBusy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    // Deliberately NOT lazy useState initializers, despite what the
    // set-state-in-effect lint rule suggests: this provider wraps
    // server-rendered pages, and `PublicKeyCredential`/localStorage only
    // exist client-side. Reading them in an initializer would make the
    // client's first hydration pass render different UI than the server
    // did — a real hydration mismatch, not just an extra render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setWebauthnSupported('PublicKeyCredential' in window);
    setSetupUnfinished(loadPendingPasskey() !== null);

    const stored = loadActiveWallet();
    if (stored) {
      setWallet(stored);
      setRestoring(false);
      return;
    }
    let cancelled = false;
    const restore = async () => {
      if (isEmailSignOutPending()) {
        // The last sign-out never reached the backend. Finish it rather than honouring the leftover cookie.
        await api.emailLogout();
        setEmailSignOutPending(false);
        return;
      }
      // An httpOnly cookie, so asking the backend is the only way to discover an email session.
      const { address } = await api.getEmailSession();
      // `current ??` keeps a passkey sign-in that finished while this was in flight.
      if (!cancelled) setWallet((current) => current ?? { kind: 'email', address });
    };
    restore()
      .catch(() => {
        // No session, or no backend: signed out, which is the default state anyway.
      })
      .finally(() => {
        if (!cancelled) setRestoring(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const cancelPrompt = useCallback(() => abortControllerRef.current?.abort(), []);

  const runPasskeyFlow = useCallback(async (action: 'create' | 'sign-in') => {
    // A ref, not `connecting`: two taps in one frame both see the old state.
    if (abortControllerRef.current) return null;
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setConnecting(action);
    setError(null);
    setSuggestCreate(false);
    try {
      const flow = action === 'create' ? createPasskeyWallet : signInWithPasskey;
      const w = await flow(setStep, controller.signal);
      setWallet(w);
      return w;
    } catch (err) {
      if (err instanceof WalletSignInError) {
        setError(err.message);
        setSuggestCreate(err.offerCreate);
      } else if (err instanceof WalletSetupUnfinishedError) {
        setError(`${err.message} Try again to finish with the same passkey.`);
        setSuggestCreate(true);
      } else if (err instanceof ApiError) {
        setError(messageFromApiError(err));
      } else {
        setError(humanizeWebAuthnError(err, action));
      }
      return null;
    } finally {
      abortControllerRef.current = null;
      setSetupUnfinished(loadPendingPasskey() !== null);
      setConnecting(null);
      setStep(null);
    }
  }, []);

  const signIn = useCallback(() => runPasskeyFlow('sign-in'), [runPasskeyFlow]);
  const createWallet = useCallback(() => runPasskeyFlow('create'), [runPasskeyFlow]);

  const startOver = useCallback(() => {
    discardPendingPasskey();
    setSetupUnfinished(false);
    setError(null);
  }, []);

  const requestEmailCode = useCallback(async (email: string) => {
    setEmailBusy(true);
    setError(null);
    try {
      await api.requestEmailCode(email);
      setCodeSentTo(email);
      return true;
    } catch (err) {
      setError(messageFromApiError(err));
      return false;
    } finally {
      setEmailBusy(false);
    }
  }, []);

  const verifyEmailCode = useCallback(
    async (code: string) => {
      if (!codeSentTo) return null;
      setEmailBusy(true);
      setError(null);
      try {
        const { address } = await api.verifyEmailCode(codeSentTo, code);
        const w: StoredWallet = { kind: 'email', address };
        setEmailSignOutPending(false);
        setWallet(w);
        setCodeSentTo(null);
        return w;
      } catch (err) {
        setError(messageFromApiError(err));
        return null;
      } finally {
        setEmailBusy(false);
      }
    },
    [codeSentTo],
  );

  const resetEmailFlow = useCallback(() => {
    setCodeSentTo(null);
    setError(null);
  }, []);

  const logout = useCallback(async () => {
    setSigningOut(true);
    setError(null);
    clearActiveWallet();
    setEmailSignOutPending(true);
    try {
      // Awaited so "signed out" is only shown once a reload can't undo it.
      await api.emailLogout();
      setEmailSignOutPending(false);
    } catch {
      // The pending flag stays: the next load ignores the cookie and retries.
    }
    setWallet(null);
    setCodeSentTo(null);
    setSuggestCreate(false);
    setSigningOut(false);
  }, []);

  const expireSession = useCallback(() => {
    setWallet((current) => (current?.kind === 'email' ? null : current));
  }, []);

  return (
    <WalletContext.Provider
      value={{
        wallet,
        restoring,
        connecting,
        step,
        error,
        suggestCreate,
        setupUnfinished,
        webauthnSupported,
        signIn,
        createWallet,
        startOver,
        cancelPrompt,
        codeSentTo,
        emailBusy,
        requestEmailCode,
        verifyEmailCode,
        resetEmailFlow,
        signingOut,
        logout,
        expireSession,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error('useWallet must be used within WalletProvider');
  return ctx;
}
