import type { NextConfig } from 'next';

// Content-Security-Policy is NOT set here: it needs a fresh nonce per
// request, so `src/proxy.ts` builds it (see `src/lib/csp.ts`). That includes
// `frame-ancestors`, which replaces X-Frame-Options: `'none'` everywhere, `*`
// on /embed/*, which is designed to be iframed by third parties.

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
    return [{ source: '/:path*', headers: baselineHeaders }];
  },
};

export default nextConfig;
