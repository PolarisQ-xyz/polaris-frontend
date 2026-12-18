import type { NextConfig } from 'next';

// ---------------------------------------------------------------------------
// Security headers
// ---------------------------------------------------------------------------
//
// The CSP header is set per request in `src/proxy.ts` (Next 16 Proxy) because
// it carries a per-request nonce; the policy itself lives in `src/lib/csp.ts`.
// Only static, nonce-independent headers are configured here.
//
// Rollout: ship the CSP as Content-Security-Policy-Report-Only first
// (CSP_REPORT_ONLY env flag, default on), verify via `curl -I` on a preview
// deploy that normal flows produce no violations, then flip CSP_REPORT_ONLY=0
// to enforce.

// Baseline security headers applied to every route.
const baselineHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,

  async headers() {
    return [
      {
        // Every route is the sign-in/trade-signing surface. CSP
        // frame-ancestors (set in src/proxy.ts, `'none'` for everything except
        // /embed/*) is the clickjacking guard here: X-Frame-Options has no
        // "allow from anywhere" value to override for /embed.
        source: '/:path*',
        headers: baselineHeaders,
      },
    ];
  },
};

export default nextConfig;
