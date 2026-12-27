'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, isUnauthorized } from './api';

const STORAGE_KEY = 'polaris.adminKey';

export type AdminKeyStatus = 'unset' | 'checking' | 'valid' | 'invalid';

interface AdminKeyContextValue {
  adminKey: string;
  setAdminKey: (key: string) => void;
  /**
   * `'unset'` — no key entered yet, no probe made. `'checking'` — a probe is in flight. `'valid'`/`'invalid'` —
   * the last probe's result for the *current* key value.
   */
  status: AdminKeyStatus;
}

const AdminKeyContext = createContext<AdminKeyContextValue | null>(null);

/**
 * Gates the whole `/admin/*` tree behind one probe of the key. Just a convenience gate, not a security boundary — the
 * key lives in the same `sessionStorage`, readable via devtools; real enforcement stays 100% server-side in `AdminGuard`.
 */
export function AdminKeyProvider({ children }: { children: React.ReactNode }) {
  const [adminKey, setAdminKeyState] = useState('');
  const [status, setStatus] = useState<AdminKeyStatus>('unset');

  useEffect(() => {
    // Not a lazy initializer (a hydration mismatch otherwise): sessionStorage
    // is only readable client-side.
    const stored = window.sessionStorage.getItem(STORAGE_KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (stored) setAdminKeyState(stored);
  }, []);

  useEffect(() => {
    // Resets status when the key is cleared (e.g. logout) — a deliberate
    // synchronous transition, same accepted pattern already suppressed in
    // wallet-provider.tsx, not an accidental
    // render-triggering setState. (Arming 'checking' below, right before
    // kicking off the async probe, isn't flagged by the same rule.)
    if (!adminKey) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStatus('unset');
      return;
    }
    let cancelled = false;
    setStatus('checking');
    api.getAdminOverview(adminKey).then(
      () => {
        if (!cancelled) setStatus('valid');
      },
      (err) => {
        if (cancelled) return;
        // Only a real 401 gates the dashboard closed. Anything else (the
        // backend down, a network blip) must not read as "bad key" — same
        // "an availability check must never become a new way to block
        // something" rule this codebase already applies elsewhere (the
        // oracle cross-check, the wallet-deploy rate limiter). Individual
        // section pages still surface that failure on their own.
        setStatus(isUnauthorized(err) ? 'invalid' : 'valid');
      },
    );
    return () => {
      cancelled = true;
    };
    // Re-probe only when the key value changes, not on every sibling-page
    // navigation within /admin/* — this provider lives in admin/layout.tsx,
    // which stays mounted across those transitions.
  }, [adminKey]);

  const setAdminKey = useCallback((key: string) => {
    setAdminKeyState(key);
    window.sessionStorage.setItem(STORAGE_KEY, key);
  }, []);

  return <AdminKeyContext.Provider value={{ adminKey, setAdminKey, status }}>{children}</AdminKeyContext.Provider>;
}

export function useAdminKey(): AdminKeyContextValue {
  const ctx = useContext(AdminKeyContext);
  if (!ctx) throw new Error('useAdminKey must be used within AdminKeyProvider');
  return ctx;
}
