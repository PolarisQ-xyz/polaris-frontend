import type { NextConfig } from 'next';
import { config } from './src/lib/config';
import { securityHeaders } from './src/lib/security-headers';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,

  experimental: {
    // Email trades wait for a ledger behind the rewrite below, which can take
    // over a minute. The default 30s would cut them off with a 500 while the
    // trade was still going through. Only affects self-hosted `next start`.
    proxyTimeout: 110_000,
  },

  /**
   * The email login calls that use the session, so its cookie belongs to this site: Safari
   * drops cookies set by the oracle's own domain. The browser's `Origin`
   * header is passed through unchanged, so this site's origin must be in the
   * oracle's CORS_ORIGINS, exactly as for the direct calls. Everything else
   * calls the oracle directly (see `firstParty` in `src/lib/api.ts`).
   */
  async rewrites() {
    // Read at build time. This server makes these calls, not the browser, so in
    // Docker the oracle has a different address here than the public one.
    const oracleUrl = (process.env.ORACLE_INTERNAL_URL ?? process.env.NEXT_PUBLIC_ORACLE_URL ?? 'http://localhost:3001').replace(/\/+$/, '');
    return [
      // Named one by one: with a wildcard, `%2e%2e` segments reach any oracle route through this site.
      {
        source: '/api/oracle/auth/email/:action(verify|logout|me|trade)',
        destination: `${oracleUrl}/auth/email/:action`,
      },
    ];
  },

  async headers() {
    return securityHeaders({
      oracleUrl: config.oracleUrl,
      isDev: process.env.NODE_ENV === 'development',
    });
  },
};

export default nextConfig;
