// ---------------------------------------------------------------------------
// Content Security Policy
// ---------------------------------------------------------------------------
//
// The app signs transactions and holds an admin key in sessionStorage, so a
// strict CSP is the last line of defense against XSS / compromised-dependency
// script injection exfiltrating the key or swapping a contract id.
//
// The policy is built per request by `src/proxy.ts` (Next 16's name for
// middleware) with a fresh nonce, following
// node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md:
// Next parses the nonce out of the request's CSP header and stamps it onto
// its own inline and chunk <script> tags; `strict-dynamic` then lets those
// trusted scripts load the rest of the bundle.
//
// Rollout: the header is sent as Content-Security-Policy-Report-Only unless
// CSP_REPORT_ONLY=0. Violations show up in the browser console ("[Report
// Only] Refused to …") and, if CSP_REPORT_URI is set, are POSTed there.
// Check a preview deploy's console on /, /market/[id] and /embed/[id] (and
// run `npm run e2e -- csp`) before flipping CSP_REPORT_ONLY=0 to enforce.

export interface CspOptions {
  nonce: string;
  /** `'none'` everywhere except `/embed/*`, which third parties may iframe. */
  frameAncestors: string;
  /** Extra origins for `connect-src` beyond `'self'`. */
  connectSrc: readonly string[];
  isDev: boolean;
  /** Optional violation report endpoint (`report-uri`). */
  reportUri?: string | null;
}

type Env = Record<string, string | undefined>;

export function toOrigin(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/**
 * Oracle origin plus the Stellar RPC origin(s) (comma-separated list, e.g.
 * primary + fallback). Falls back to public testnet RPC so the app works
 * out of the box.
 */
export function connectSrcFromEnv(env: Env): string[] {
  const oracle = toOrigin(env.NEXT_PUBLIC_ORACLE_URL) ?? toOrigin(env.ORACLE_URL);
  const rpc = (env.NEXT_PUBLIC_STELLAR_RPC_URL ?? env.STELLAR_RPC_URL ?? '')
    .split(',')
    .map((u) => toOrigin(u.trim()))
    .filter((o): o is string => o !== null);
  return Array.from(
    new Set([
      ...(oracle ? [oracle] : []),
      ...(rpc.length > 0 ? rpc : ['https://soroban-testnet.stellar.org']),
    ]),
  );
}

/** `/embed/*` is designed to run inside a third-party <iframe>; everything else is the trade-signing surface and must not be framed (clickjacking). */
export function frameAncestorsFor(pathname: string): string {
  return pathname === '/embed' || pathname.startsWith('/embed/') ? '*' : "'none'";
}

export function cspHeaderName(env: Env): 'Content-Security-Policy' | 'Content-Security-Policy-Report-Only' {
  return env.CSP_REPORT_ONLY === '0' ? 'Content-Security-Policy' : 'Content-Security-Policy-Report-Only';
}

/** A fresh, unguessable value for every request. */
export function generateNonce(): string {
  return btoa(crypto.randomUUID());
}

export function buildCsp({ nonce, frameAncestors, connectSrc, isDev, reportUri }: CspOptions): string {
  const report = toOrigin(reportUri ?? undefined) ? reportUri : null;
  return [
    "default-src 'self'",
    // 'self' is ignored by browsers that honor 'strict-dynamic'; it's kept as
    // the fallback for ones that don't. 'unsafe-eval' is dev-only: React uses
    // eval there to rebuild server error stacks.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    // Inline style attributes are used throughout the UI.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    // Dev adds websockets for HMR.
    `connect-src ${["'self'", ...connectSrc, ...(isDev ? ['ws:', 'wss:'] : [])].join(' ')}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    `frame-ancestors ${frameAncestors}`,
    "frame-src 'self'",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    // Not in dev: it would upgrade http://localhost subresource loads to https.
    ...(isDev ? [] : ['upgrade-insecure-requests']),
    ...(report ? [`report-uri ${report}`] : []),
  ].join('; ');
}
