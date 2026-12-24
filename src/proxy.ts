import { NextResponse, type NextRequest } from 'next/server';
import { buildCsp, connectSrcFromEnv, cspHeaderName, frameAncestorsFor, generateNonce } from '@/lib/csp';

/**
 * Per-request CSP nonce (#289). See `src/lib/csp.ts` for the policy and the
 * rollout plan. Next reads the nonce back out of the request's CSP header
 * and applies it to its own scripts; `x-nonce` is for our own server
 * components (the root layout's theme script).
 */
export function proxy(request: NextRequest) {
  const nonce = generateNonce();
  const csp = buildCsp({
    nonce,
    frameAncestors: frameAncestorsFor(request.nextUrl.pathname),
    connectSrc: connectSrcFromEnv(process.env),
    isDev: process.env.NODE_ENV !== 'production',
    reportUri: process.env.CSP_REPORT_URI,
  });
  const headerName = cspHeaderName(process.env);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set(headerName, csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set(headerName, csp);
  return response;
}

export const config = {
  matcher: [
    {
      // Everything but static assets and image optimization, which carry no
      // inline scripts. Prefetches are skipped too: they're RSC payloads,
      // not documents.
      source: '/((?!_next/static|_next/image|favicon.ico).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
