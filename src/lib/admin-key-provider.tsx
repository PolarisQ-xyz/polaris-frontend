'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, isUnauthorized } from './api';
import { qk } from './query-keys';

const STORAGE_KEY = 'polaris.adminKey';

export type AdminKeyStatus = 'unset' | 'checking' | 'valid' | 'invalid';

interface AdminKeyContextValue {
  adminKey: string;
  setAdminKey: (key: string) => void;
  /**
   * `'unset'` — no key entered yet, no probe made (no network call before
   * a key exists). `'checking'` — a probe is in flight. `'valid'`/`'invalid'` —
   * the last probe's result for the *current* key value.
   */
  status: AdminKeyStatus;
  /**
   * Clears the stored key and returns to the gate. Removes the
   * `sessionStorage` entry so a reload after locking does not restore
   * access, resets in-memory state to `'unset'`, and drops every cached
   * `['admin', …]` query so dashboard data doesn't linger in memory.
   */
  lock: () => void;
}

const AdminKeyContext = createContext<AdminKeyContextValue | null>(null);

/**
 * The app's only admin-key source, scoped to the `/admin/*` tree (it lives
 * in `admin/layout.tsx`). Every admin page, including the create-market
 * form at `/admin/create`, reads the key from here (#323).
 *
 * New behavior, not a promotion of old behavior: today's flat admin page
 * does zero gating (just disables buttons on an empty key) and lets a bad
 * key 401 inline per action. This gates the *whole* `/admin/*` tree behind
 * one probe. Still just a convenience gate, not a security boundary — the
 * key lives in the same `sessionStorage`, readable via devtools exactly as
 * before; real enforcement stays 100% server-side in `AdminGuard`.
 */
export function AdminKeyProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [adminKey, setAdminKeyState] = useState('');
  const [status, setStatus] = useState<AdminKeyStatus>('unset');

  useEffect(() => {
    // sessionStorage is only readable client-side, and the server renders
    // with no key, so reading it in a lazy initializer would make the
    // client's first hydration pass differ from the server markup. The
    // effect's one extra render avoids that hydration mismatch.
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

  const lock = useCallback(() => {
    window.sessionStorage.removeItem(STORAGE_KEY);
    setAdminKeyState('');
    setStatus('unset');
    // removeQueries, not invalidateQueries: invalidating would refetch with
    // the key we're discarding and keep the old data around meanwhile.
    queryClient.removeQueries({ queryKey: qk.admin.all() });
  }, [queryClient]);

  const value = useMemo(
    () => ({ adminKey, setAdminKey, status, lock }),
    [adminKey, setAdminKey, status, lock],
  );

  return <AdminKeyContext.Provider value={value}>{children}</AdminKeyContext.Provider>;
}

export function useAdminKey(): AdminKeyContextValue {
  const ctx = useContext(AdminKeyContext);
  if (!ctx) throw new Error('useAdminKey must be used within AdminKeyProvider');
  return ctx;
}
