import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,

  experimental: {
    // Email trades wait for a ledger behind the rewrite below, which can take
    // over a minute. The default 30s would cut them off with a 500 while the
    // trade was still going through. Only affects self-hosted `next start`.
    proxyTimeout: 110_000,
  },

  /**
   * Email login only, so its session cookie belongs to this site: Safari
   * drops cookies set by the oracle's own domain. The browser's `Origin`
   * header is passed through unchanged, so this site's origin must be in the
   * oracle's CORS_ORIGINS, exactly as for the direct calls. Everything else
   * calls the oracle directly (see `firstParty` in `src/lib/api.ts`).
   */
  async rewrites() {
    const oracleUrl = (process.env.NEXT_PUBLIC_ORACLE_URL ?? 'http://localhost:3001').replace(/\/+$/, '');
    return [
      // Named one by one: with a wildcard, `%2e%2e` segments reach any oracle route through this site.
      {
        source: '/api/oracle/auth/email/:action(request|verify|logout|me|trade)',
        destination: `${oracleUrl}/auth/email/:action`,
      },
    ];
  },

  async headers() {
    return [
      {
        // /embed/* is designed to run inside a third-party <iframe> — no
        // X-Frame-Options/frame-ancestors restriction here (Next.js sets
        // none by default, which is what we want: allow framing from
        // anywhere, deliberately, since "embed this on any site" is the
        // point). The Permissions-Policy grant here is the response-side
        // half of enabling WebAuthn in a cross-origin iframe; the embedding
        // page's own <iframe allow="..."> attribute is the other half and
        // is NOT something this header can substitute for — see the
        // embed page's doc comment and the "Get embed code" snippet.
        source: '/embed/:path*',
        headers: [
          {
            key: 'Permissions-Policy',
            value: 'publickey-credentials-get=*, publickey-credentials-create=*',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
