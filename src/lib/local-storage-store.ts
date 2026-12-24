/**
 * One localStorage key as an external store for `useSyncExternalStore`, so
 * hooks read persisted preferences without a setState-in-effect (#294).
 *
 * - Other tabs: the browser's `storage` event (fired only in *other* tabs)
 *   notifies subscribers, so a change made elsewhere shows up here.
 * - This tab: `set` notifies subscribers directly, since no `storage` event
 *   fires in the tab that wrote.
 * - Server and hydration: callers pass `getServerSnapshot` (always `null`),
 *   so the first client render matches the server markup, and React then
 *   re-renders with the stored value. No hydration mismatch.
 * - Storage unavailable (private mode, blocked site data): a value this tab
 *   set is kept in memory, so the choice still applies for this session.
 *
 * Snapshots are the raw stored strings. Strings compare by value, so an
 * unchanged key never looks like a change; parse them with `useMemo`.
 */
export interface LocalStorageStore {
  subscribe: (onChange: () => void) => () => void;
  getSnapshot: () => string | null;
  getServerSnapshot: () => string | null;
  set: (value: string) => void;
}

export function createLocalStorageStore(key: string): LocalStorageStore {
  const listeners = new Set<() => void>();
  // Set only when storage refused a write; wins over storage until a write succeeds.
  let unsaved: string | undefined;

  return {
    subscribe(onChange) {
      listeners.add(onChange);
      const onStorage = (e: StorageEvent) => {
        // `key === null` means another tab called `localStorage.clear()`.
        if (e.key === key || e.key === null) onChange();
      };
      window.addEventListener('storage', onStorage);
      return () => {
        listeners.delete(onChange);
        window.removeEventListener('storage', onStorage);
      };
    },
    getSnapshot() {
      if (unsaved !== undefined) return unsaved;
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    getServerSnapshot() {
      return null;
    },
    set(value) {
      try {
        window.localStorage.setItem(key, value);
        unsaved = undefined;
      } catch {
        unsaved = value;
      }
      for (const listener of listeners) listener();
    },
  };
}
