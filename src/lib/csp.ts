// ---------------------------------------------------------------------------
// Content-Security-Policy builder (shared by src/proxy.ts)
// ---------------------------------------------------------------------------
//
// The app signs transactions and holds an admin key in sessionStorage, so a
// strict CSP is the last line of defense against XSS / compromised-dependency
// script injection exfiltrating the key or swapping a contract id.
//
// `script-src` uses a per-request nonce per Next's CSP guide:
//   https://nextjs.org/docs/app/guides/content-security-policy
// The nonce is generated in `src/proxy.ts`, set on the `x-nonce` request
// header (Next reads it and stamps its own <script> tags), and substituted
// into the CSP response header set there.
//
// `connect-src` is restricted to the configured oracle URL and Stellar RPC
// origins. These are read from env. Provide sensible defaults for the public
// Stellar networks; override via env for custom deployments.
//
// Rollout: ship as Content-Security-Policy-Report-Only first (CSP_REPORT_ONLY
// env flag, default on), verify via `curl -I` on a preview deploy that normal
// flows produce no violations, then flip CSP_REPORT_ONLY=0 to enforce.

function toOrigin(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

function connectSources(): string[] {
  // Configured oracle URL (server-side proxy or direct oracle endpoint).
  const oracleOrigin = toOrigin(process.env.NEXT_PUBLIC_ORACLE_URL) ?? toOrigin(process.env.ORACLE_URL);

  // Stellar RPC origin(s). Support a comma-separated list so multiple RPC
  // endpoints (e.g. primary + fallback) can be allowed.
  const rpcOrigins = (process.env.NEXT_PUBLIC_STELLAR_RPC_URL ?? process.env.STELLAR_RPC_URL ?? '')
    .split(',')
    .map((u) => toOrigin(u.trim()))
    .filter((o): o is string => o !== null);

  // Default to the public Stellar RPC if nothing is configured, so the app
  // still works out of the box.
  return Array.from(
    new Set([
      "'self'",
      ...(oracleOrigin ? [oracleOrigin] : []),
      ...(rpcOrigins.length > 0 ? rpcOrigins : ['https://soroban-testnet.stellar.org']),
    ]),
  );
}

/** True until CSP_REPORT_ONLY=0 flips the policy to enforce mode. */
export function isCspReportOnly(): boolean {
  return process.env.CSP_REPORT_ONLY !== '0';
}

/** Response header name for the current rollout mode. */
export function cspHeaderName(): string {
  return isCspReportOnly() ? 'Content-Security-Policy-Report-Only' : 'Content-Security-Policy';
}

/**
 * `frame-ancestors` for a pathname: `/embed/*` is designed to run inside a
 * third-party <iframe>, so it is reopened to `*`; every other route refuses
 * framing (`'none'`).
 */
export function cspFrameAncestors(pathname: string): string {
  return pathname === '/embed' || pathname.startsWith('/embed/') ? '*' : "'none'";
}

/** Unpredictable, one-time nonce for a single request. */
export function generateNonce(): string {
  return Buffer.from(crypto.randomUUID()).toString('base64');
}

/**
 * Build the CSP header value for one request. `nonce` must come from
 * `generateNonce()` for that request; there is no placeholder left to fill in.
 */
export function buildCsp(frameAncestors: string, nonce: string): string {
  return [
    "default-src 'self'",
    // Nonce-based script-src per Next's CSP guide. 'strict-dynamic' lets
    // nonce-trusted scripts load further scripts (Next's chunk loader).
    // 'unsafe-eval' is only needed in dev for React Refresh; keep it out of
    // production.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${
      process.env.NODE_ENV !== 'production' ? " 'unsafe-eval'" : ''
    }`,
    // Next injects inline styles; 'unsafe-inline' is required for styled-jsx
    // and inline style attributes unless you adopt a style nonce strategy.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src ${connectSources().join(' ')}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    `frame-ancestors ${frameAncestors}`,
    "frame-src 'self'",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    'upgrade-insecure-requests',
  ].join('; ');
}
