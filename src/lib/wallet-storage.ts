/**
 * What this device remembers about wallets. Three separate things, because
 * mixing them is how signing out used to strand funds:
 *
 * - the ACTIVE wallet: who is signed in. Cleared by signing out.
 * - KNOWN wallets: every passkey wallet used here. Survives signing out,
 *   because for wallets made before the backend stored credential ids this
 *   is the only record linking the passkey to its address.
 * - a PENDING passkey: registered with the authenticator, but its wallet
 *   isn't deployed yet. Kept so a retry finishes that one instead of
 *   registering another.
 *
 * None of it is secret: ids, public keys and addresses only.
 */
const ACTIVE_KEY = 'polaris.passkeyWallet'; // name predates known wallets; kept so current users stay signed in
const KNOWN_KEY = 'polaris.knownWallets';
const PENDING_KEY = 'polaris.pendingPasskey';
const SIGNED_OUT_KEY = 'polaris.emailSignOutPending';

/**
 * Two ways a user ends up with a usable Soroban address, sharing the same
 * on-chain wallet contract and the same `callAsWallet` trade path — see
 * `wallet-provider.tsx`. `'passkey'` persists here (the credential lives in
 * the browser/OS, this is just a pointer to it); `'email'` persists as an
 * httpOnly session cookie instead and is never stored here.
 */
export type StoredWallet =
  | { kind: 'passkey'; credentialId: string; address: string }
  | { kind: 'email'; address: string };

export type PasskeyWallet = Extract<StoredWallet, { kind: 'passkey' }>;

export interface PendingPasskey {
  credentialId: string;
  publicKeyHex: string;
}

/** Storage can be missing (SSR), blocked (private modes, some iframes), full, or hold junk. None of those may break the app: junk reads as "nothing here". */
function read(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Signed in for this page view only.
  }
}

/**
 * Copies a value we can't use to `<key>.unreadable` before it gets
 * replaced. It may be the only trace of a wallet address, so it is kept
 * where support can recover it rather than silently dropped.
 */
function keepIfUnreadable(key: string, isUsable: (value: unknown) => boolean): void {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw !== null && !isUsable(read(key))) window.localStorage.setItem(`${key}.unreadable`, raw);
  } catch {
    // Storage is blocked or full; there is nowhere to keep it.
  }
}

function asPasskeyWallet(value: unknown): PasskeyWallet | null {
  const v = value as { kind?: unknown; credentialId?: unknown; address?: unknown } | null;
  // Wallets saved before the `kind` field existed are always passkey wallets.
  if (!v || (v.kind !== undefined && v.kind !== 'passkey')) return null;
  if (typeof v.credentialId !== 'string' || typeof v.address !== 'string' || !v.credentialId || !v.address) return null;
  return { kind: 'passkey', credentialId: v.credentialId, address: v.address };
}

export function loadKnownWallets(): PasskeyWallet[] {
  const list = read(KNOWN_KEY);
  return Array.isArray(list) ? list.map(asPasskeyWallet).filter((w) => w !== null) : [];
}

function rememberWallet(wallet: PasskeyWallet): void {
  keepIfUnreadable(KNOWN_KEY, (v) => Array.isArray(v) && v.every((w) => asPasskeyWallet(w) !== null));
  const others = loadKnownWallets().filter((w) => w.credentialId !== wallet.credentialId);
  write(KNOWN_KEY, [wallet, ...others]);
}

/** Also the migration: anyone signed in from before known wallets existed gets remembered here, on their first load. */
export function loadActiveWallet(): PasskeyWallet | null {
  const active = asPasskeyWallet(read(ACTIVE_KEY));
  if (active && !findKnownWallet(active.credentialId)) rememberWallet(active);
  return active;
}

export function saveActiveWallet(wallet: PasskeyWallet): void {
  rememberWallet(wallet);
  keepIfUnreadable(ACTIVE_KEY, (v) => asPasskeyWallet(v) !== null);
  write(ACTIVE_KEY, wallet);
}

export function clearActiveWallet(): void {
  loadActiveWallet(); // make sure it is remembered before forgetting it is active
  keepIfUnreadable(ACTIVE_KEY, (v) => asPasskeyWallet(v) !== null);
  write(ACTIVE_KEY, null);
}

export function findKnownWallet(credentialId: string): PasskeyWallet | undefined {
  return loadKnownWallets().find((w) => w.credentialId === credentialId);
}

export function loadPendingPasskey(): PendingPasskey | null {
  const v = read(PENDING_KEY) as Partial<PendingPasskey> | null;
  return v && typeof v.credentialId === 'string' && typeof v.publicKeyHex === 'string'
    ? { credentialId: v.credentialId, publicKeyHex: v.publicKeyHex }
    : null;
}

export function savePendingPasskey(pending: PendingPasskey | null): void {
  write(PENDING_KEY, pending);
}

/** Set while signing out and cleared once the backend confirms the cookie is gone, so a failed sign-out can't sign the user back in on reload. */
export function isEmailSignOutPending(): boolean {
  return read(SIGNED_OUT_KEY) === true;
}

export function setEmailSignOutPending(pending: boolean): void {
  write(SIGNED_OUT_KEY, pending ? true : null);
}
