import { config } from './config';
import type { WebAuthnAssertion } from './webauthn';

/** Reads. The live oracle has answered `/markets` in ~8s cold, so this can't be much tighter. */
const READ_TIMEOUT_MS = 25_000;
/** Simulates against Soroban RPC, but writes nothing. */
const PREPARE_TIMEOUT_MS = 40_000;
/**
 * Anything that waits for a ledger. The backend polls for up to ~60s after
 * sending, so giving up sooner would report failures on trades that land.
 */
const ONCHAIN_TIMEOUT_MS = 100_000;

interface RequestOptions extends RequestInit {
  timeoutMs?: number;
  /**
   * This call submits a transaction, so once it has been sent a missing
   * answer does not mean "nothing happened". See `ApiError.mayHaveLanded`.
   */
  submitsTransaction?: boolean;
  /**
   * Go through this app's own `/api/oracle/*` rewrite (see `next.config.ts`)
   * instead of calling the oracle directly. Only for the `/auth/email/*` calls that use the session: it
   * makes the session cookie first-party, which Safari needs. Everything
   * else stays direct so the oracle's per-IP limits see the real client.
   */
  firstParty?: boolean;
}

export type ApiErrorKind = 'http' | 'network' | 'timeout';

/** `.message` is for logs; show users `messageFromApiError(err)` instead. */
export class ApiError extends Error {
  constructor(
    readonly kind: ApiErrorKind,
    technicalMessage: string,
    readonly details: {
      status?: number;
      /** The backend's own `message`, with string arrays joined. */
      serverMessage?: string;
      /** The transaction may be on-chain even though this call failed. */
      mayHaveLanded?: boolean;
    } = {},
  ) {
    super(technicalMessage);
    this.name = 'ApiError';
  }

  get status(): number | undefined {
    return this.details.status;
  }

  get serverMessage(): string | undefined {
    return this.details.serverMessage;
  }

  get mayHaveLanded(): boolean {
    return this.details.mayHaveLanded === true;
  }
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { timeoutMs = READ_TIMEOUT_MS, submitsTransaction = false, firstParty = false, ...init } = options;
  const label = `${init.method ?? 'GET'} ${path.split('?')[0]}`;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let res: Response;
  let text: string;
  try {
    res = await fetch(firstParty ? `/api/oracle${path}` : `${config.oracleUrl}${path}`, {
      ...init,
      signal: controller.signal,
      // The only cookie in play is the email session, which is first-party.
      credentials: firstParty ? 'same-origin' : 'omit',
      headers: {
        // Only on writes: on a plain GET it would force a CORS preflight,
        // doubling the round trips of every read.
        ...(init.method && init.method !== 'GET' ? { 'content-type': 'application/json' } : {}),
        ...init.headers,
      },
    });
    // Inside the try: the body can stall or drop just like the headers can.
    text = await res.text();
  } catch (err) {
    throw new ApiError(timedOut ? 'timeout' : 'network', `${label} ${timedOut ? 'timed out' : 'failed'}: ${String(err)}`, {
      mayHaveLanded: submitsTransaction,
    });
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    const serverMessage = parseServerMessage(text);
    throw new ApiError('http', `${label} failed: ${res.status} ${serverMessage ?? '(no JSON message)'}`, {
      status: res.status,
      serverMessage,
      // A 4xx is the backend saying the call was refused or failed on-chain,
      // and its own 503 (one with a message) means "never sent". Any other 5xx
      // on a submit can be a proxy giving up on a backend that is still
      // waiting for the ledger.
      mayHaveLanded:
        submitsTransaction &&
        ((res.status >= 500 && !(res.status === 503 && serverMessage)) || /not confirmed after/i.test(serverMessage ?? '')),
    });
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ApiError('http', `${label} returned ${res.status} with a non-JSON body`, {
      status: res.status,
      mayHaveLanded: submitsTransaction,
    });
  }
}

/** The answer was lost on the way, as opposed to slow (a timeout, a 504) or refused. A proxy whose connection to the backend drops answers 500 or 502. */
function lostConnection(err: unknown): boolean {
  if (!(err instanceof ApiError) || !err.mayHaveLanded) return false;
  return err.kind === 'network' || err.status === 500 || err.status === 502;
}

/** Nest errors are `{ statusCode, message }`, where `message` is a string or (from the validation pipe) a string array. */
function parseServerMessage(body: string): string | undefined {
  try {
    const message = (JSON.parse(body) as { message?: unknown } | null)?.message;
    if (typeof message === 'string') return message;
    if (Array.isArray(message)) return message.filter((m) => typeof m === 'string').join('. ') || undefined;
  } catch {
    // Not JSON (a proxy's HTML error page, or an empty body).
  }
  return undefined;
}

export function errorStatus(err: unknown): number | undefined {
  return err instanceof ApiError ? err.status : undefined;
}

/** True only for a real "this key is wrong/missing" response — see `AdminGuard`, which throws `UnauthorizedException` (401) specifically so callers like `AdminKeyProvider`'s probe can rely on this rather than guessing from a generic network failure. */
export function isUnauthorized(err: unknown): boolean {
  return errorStatus(err) === 401;
}

/** An older backend answers a route it doesn't have with Nest's "Cannot GET /path", which is not the same as "looked, and found nothing". */
export function isMissingEndpoint(err: unknown): boolean {
  return errorStatus(err) === 404 && /^Cannot (GET|POST) /.test((err as ApiError).serverMessage ?? '');
}

export function mayHaveLanded(err: unknown): boolean {
  return err instanceof ApiError && err.mayHaveLanded;
}

function adminGet<T>(path: string, adminKey: string): Promise<T> {
  return request<T>(path, { headers: { 'x-admin-key': adminKey } });
}

export interface WatchedMarket {
  contractId: string;
  strikePriceCents: string;
  expiry: number;
  gracePeriodSecs: number;
  feedId: number;
  status: 'watching' | 'settling' | 'settled' | 'cancelling' | 'cancelled' | 'pending';
  lastError?: string;
  settleTxHash?: string;
  createdAt: number;
  updatedAt: number;
}

export interface OnChainMarket {
  admin: string;
  collateral: string;
  strikePrice: string;
  expiry: string;
  gracePeriod: string;
  lazerContract: string;
  feedId: number;
  baseFeeBps: number;
  minFeeBps: number;
  treasury: string;
  status: 'Open' | 'ResolvedYes' | 'ResolvedNo' | 'Cancelled';
  finalPrice: string;
  poolYes: string;
  poolNo: string;
  totalSupply: string;
  initialLiquidity: string;
}

/**
 * `polaris-perpetual` — continuous trading, no strike/expiry/settle (see
 * `polaris-contracts/README.md`'s "The perpetual contract"). Deliberately
 * its own type, not `Partial<WatchedMarket>`/`Partial<OnChainMarket>`: a
 * perpetual genuinely has none of `strikePriceCents`/`expiry`/
 * `gracePeriodSecs`/`feedId`/`strikePrice`/`finalPrice`, so making those
 * optional-on-a-market-shape would misrepresent a structural difference as
 * a display nicety.
 */
export interface WatchedPerpetual {
  contractId: string;
  status: 'watching' | 'terminated';
  lastError?: string;
  terminateTxHash?: string;
  createdAt: number;
  updatedAt: number;
}

export interface OnChainPerpetual {
  admin: string;
  collateral: string;
  baseFeeBps: number;
  minFeeBps: number;
  treasury: string;
  status: 'Open' | 'Terminated';
  poolYes: string;
  poolNo: string;
  totalSupply: string;
  initialLiquidity: string;
  /** `0`/`"0"` until a `record_price_checkpoint` call has ever succeeded — purely informational, see the contract's own doc comment. No perpetual this backend deploys has an oracle configured yet, so this stays `"0"` in practice. */
  lastPriceCents: string;
  lastPriceAt: string;
}

export interface AdminOverview {
  totalMarkets: number;
  marketsByStatus: Record<string, number>;
  totalPerpetuals: number;
  perpetualsByStatus: Record<string, number>;
  vaultBalanceStroops: string | null;
  totalWalletActions: number;
  settlementChecksByOutcome: { ok: number; skipped: number; failed: number };
}

export interface AdminFeeRevenue {
  totalStroops: string;
  byMarket: { contractId: string; stroops: string }[];
  sampleSize: number;
}

export interface VaultFlow {
  id: number;
  vault_contract_id: string;
  amount_stroops: string;
  market_contract_id: string;
  tx_hash: string;
  created_at: number;
}

export type AdminTreasury =
  | { configured: false }
  | {
      configured: true;
      vaultContract: string;
      balanceStroops: string;
      totalDepositedStroops: string;
      recentWithdrawals: VaultFlow[];
    };

export interface AdminWallets {
  passkeyAddressesSeen: string[];
  emailWallets: { email: string; address: string; createdAt: number }[];
}

export interface AdminNetwork {
  status: string;
  latestLedger: number;
  oldestLedger: number;
  ledgerRetentionWindow: number;
  oraclePublicKey: string;
  deployerPublicKey: string;
  contracts: Record<string, string | undefined>;
  wasmHashes: Record<string, string | undefined>;
}

export interface SettlementCheck {
  id: number;
  market_contract_id: string;
  lazer_price_cents: string | null;
  hermes_price_cents: string | null;
  divergence_bps: number | null;
  outcome: 'ok' | 'skipped' | 'failed';
  reason: string | null;
  created_at: number;
}

export const api = {
  /** 404 on a backend that predates it; see `usePublicConfig`. */
  getPublicConfig: () => request<{ network: string; emailLoginEnabled: boolean }>('/config/public'),

  listMarkets: () => request<WatchedMarket[]>('/markets'),
  /** Every tracked market for one feed, newest first — used to find a resolved market's auto-rolled successor (see MarketFactoryService in polaris-oracle). */
  listMarketsForFeed: (feedId: number) => request<WatchedMarket[]>(`/markets?feedId=${feedId}`),
  getMarket: (id: string) => request<WatchedMarket>(`/markets/${id}`),
  getMarketState: (id: string) => request<OnChainMarket>(`/markets/${id}/state`),
  getPosition: (id: string, address: string) =>
    request<{ yes: string; no: string }>(`/markets/${id}/position?address=${encodeURIComponent(address)}`),
  getPrice: (id: string) =>
    request<{ yesBps: number; noBps: number; yesBpsChange: number | null }>(`/markets/${id}/price`),
  getFee: (id: string) => request<{ feeBps: number }>(`/markets/${id}/fee`),
  /** XLM in dollars from the feed that decides markets, and when it was observed (unix seconds). */
  getSpotPrice: () => request<{ usd: string; at: number }>('/prices/spot'),
  getTickerPrice: (feedId: string) => request<unknown>(`/prices/${feedId}`),

  faucet: (address: string) =>
    request<{ funded: boolean; alreadyExists: boolean }>('/markets/faucet', {
      method: 'POST',
      body: JSON.stringify({ address }),
      timeoutMs: PREPARE_TIMEOUT_MS,
    }),

  /** `credentialId` lets the same passkey find this wallet again from another browser. Deterministic per key, so repeating it after a failure is safe. */
  deployWallet: async (publicKeyHex: string, credentialId: string): Promise<{ address: string }> => {
    const deploy = (body: Record<string, string>) =>
      request<{ address: string }>('/wallets/deploy', {
        method: 'POST',
        body: JSON.stringify(body),
        timeoutMs: ONCHAIN_TIMEOUT_MS,
      });
    try {
      return await deploy({ publicKeyHex, credentialId });
    } catch (err) {
      // An older backend whitelists its body fields and refuses this one.
      if (errorStatus(err) === 400 && /property credentialId should not exist/.test((err as ApiError).serverMessage ?? '')) {
        return deploy({ publicKeyHex });
      }
      throw err;
    }
  },

  /** The caller MUST check a fresh passkey assertion against `publicKeyHex` before trusting `address` — see `signInWithPasskey`. */
  getWalletByCredential: (credentialId: string) =>
    request<{ address: string; publicKeyHex: string }>(
      `/wallets/by-credential?credentialId=${encodeURIComponent(credentialId)}`,
    ),

  /** Contracts this wallet has acted on through the relay. Not proof of holding nothing elsewhere — see `usePortfolio`. */
  getWalletActivity: (address: string) =>
    request<{ contracts: { contractId: string; contractKind: 'market' | 'perpetual' }[] }>(
      `/wallets/activity?address=${encodeURIComponent(address)}`,
    ),

  /** Spendable native-XLM collateral balance, in stroops — same shape for a passkey or email-custodial wallet. */
  getBalance: (address: string) =>
    request<{ balanceStroops: string }>(`/wallets/balance?address=${encodeURIComponent(address)}`),

  prepareAuth: (params: {
    walletAddress: string;
    contractId: string;
    function: string;
    args: Record<string, string | number>;
    /** Which compiled contract spec the backend encodes `args` against — see `polaris-oracle/README.md`'s "Perpetual markets". Omit for a classic market. */
    contractKind?: 'market' | 'perpetual';
  }) =>
    request<{ entryXdr: string; signaturePayloadHex: string; validUntilLedgerSeq: number }>(
      '/wallets/tx/prepare',
      { method: 'POST', body: JSON.stringify(params), timeoutMs: PREPARE_TIMEOUT_MS },
    ),

  submitAuth: (params: {
    entryXdr: string;
    validUntilLedgerSeq: number;
    contractId: string;
    function: string;
    args: Record<string, string | number>;
    assertion: WebAuthnAssertion;
    contractKind?: 'market' | 'perpetual';
  }) =>
    request<{ txHash: string }>('/wallets/tx/submit', {
      method: 'POST',
      body: JSON.stringify(params),
      timeoutMs: ONCHAIN_TIMEOUT_MS,
      submitsTransaction: true,
    }),

  // email login (fallback for browsers/webviews without usable WebAuthn — see `wallet-provider.tsx`)
  requestEmailCode: (email: string) =>
    request<{ sent: boolean }>('/auth/email/request', {
      method: 'POST',
      body: JSON.stringify({ email }),
      // Direct, unlike the calls below: it sets no cookie, and the oracle
      // limits codes per client address, which the rewrite would hide.
    }),
  verifyEmailCode: (email: string, code: string) =>
    request<{ address: string }>('/auth/email/verify', {
      method: 'POST',
      body: JSON.stringify({ email, code }),
      firstParty: true,
      // First sign-in for an email creates its wallet on-chain.
      timeoutMs: ONCHAIN_TIMEOUT_MS,
    }),
  getEmailSession: () => request<{ email: string; address: string }>('/auth/email/me', { firstParty: true }),
  emailLogout: () => request<{ ok: boolean }>('/auth/email/logout', { method: 'POST', body: '{}', firstParty: true, timeoutMs: 8_000 }),
  /**
   * The id lets the backend recognise a request that was sent again, so it
   * can't trade twice. That also makes it safe to send again ourselves when
   * the connection drops: the backend answers with the first one's outcome,
   * or runs it if it never arrived.
   */
  emailTrade: (params: {
    contractId: string;
    function: string;
    args: Record<string, string | number>;
    contractKind?: 'market' | 'perpetual';
  }) => {
    const body = JSON.stringify({ ...params, requestId: crypto.randomUUID() });
    const send = () =>
      request<{ txHash: string }>('/auth/email/trade', {
        method: 'POST',
        body,
        firstParty: true,
        timeoutMs: ONCHAIN_TIMEOUT_MS,
        submitsTransaction: true,
      });
    return send().catch((err: unknown) => {
      if (lostConnection(err)) return send();
      throw err;
    });
  },

  // perpetuals — see `polaris-oracle/README.md`'s "Perpetual markets" for
  // why this is a parallel set of endpoints/types, not a `market`-shaped
  // union: no strike/expiry/settle exist on this contract at all.
  listPerpetuals: () => request<WatchedPerpetual[]>('/perpetuals'),
  getPerpetual: (id: string) => request<WatchedPerpetual>(`/perpetuals/${id}`),
  getPerpetualState: (id: string) => request<OnChainPerpetual>(`/perpetuals/${id}/state`),
  getPerpetualPosition: (id: string, address: string) =>
    request<{ yes: string; no: string }>(`/perpetuals/${id}/position?address=${encodeURIComponent(address)}`),
  getPerpetualPrice: (id: string) => request<{ yesBps: number; noBps: number }>(`/perpetuals/${id}/price`),
  getPerpetualFee: (id: string) => request<{ feeBps: number }>(`/perpetuals/${id}/fee`),

  // admin
  createPerpetual: (adminKey: string, body: Record<string, unknown>) =>
    request<WatchedPerpetual & { initTxHash: string }>('/perpetuals/create', {
      method: 'POST',
      headers: { 'x-admin-key': adminKey },
      timeoutMs: ONCHAIN_TIMEOUT_MS,
      body: JSON.stringify(body),
    }),
  triggerTerminate: (adminKey: string, id: string) =>
    request<WatchedPerpetual>(`/perpetuals/${id}/terminate`, { method: 'POST', headers: { 'x-admin-key': adminKey }, timeoutMs: ONCHAIN_TIMEOUT_MS }),
  /** Admin-triggered, not scheduled — see `polaris-oracle/README.md`'s "Perpetual markets". Only meaningful for a perpetual whose `price_oracle` bundle is actually configured (`MOCK_REDSTONE_CONTRACT` set on the backend); otherwise the backend itself returns a clear error. */
  triggerCheckpoint: (adminKey: string, id: string) =>
    request<OnChainPerpetual & { txHash: string }>(`/perpetuals/${id}/checkpoint`, {
      method: 'POST',
      headers: { 'x-admin-key': adminKey },
      timeoutMs: ONCHAIN_TIMEOUT_MS,
    }),

  // admin
  createMarket: (adminKey: string, body: Record<string, unknown>) =>
    request<WatchedMarket & { initTxHash: string }>('/markets/create', {
      method: 'POST',
      headers: { 'x-admin-key': adminKey },
      timeoutMs: ONCHAIN_TIMEOUT_MS,
      body: JSON.stringify(body),
    }),
  triggerSettle: (adminKey: string, id: string) =>
    request<WatchedMarket>(`/markets/${id}/settle`, { method: 'POST', headers: { 'x-admin-key': adminKey }, timeoutMs: ONCHAIN_TIMEOUT_MS }),
  triggerCancel: (adminKey: string, id: string) =>
    request<WatchedMarket>(`/markets/${id}/cancel`, { method: 'POST', headers: { 'x-admin-key': adminKey }, timeoutMs: ONCHAIN_TIMEOUT_MS }),

  // admin dashboard — every call here is what AdminKeyProvider's gate probes with
  getAdminOverview: (adminKey: string) => adminGet<AdminOverview>('/admin/overview', adminKey),
  getAdminFeeRevenue: (adminKey: string) => adminGet<AdminFeeRevenue>('/admin/fee-revenue', adminKey),
  getAdminTreasury: (adminKey: string) => adminGet<AdminTreasury>('/admin/treasury', adminKey),
  getAdminWallets: (adminKey: string) => adminGet<AdminWallets>('/admin/wallets', adminKey),
  getAdminNetwork: (adminKey: string) => adminGet<AdminNetwork>('/admin/network', adminKey),
  getAdminSettlementChecks: (adminKey: string) =>
    adminGet<{ checks: SettlementCheck[] }>('/admin/settlement-checks', adminKey),
};
