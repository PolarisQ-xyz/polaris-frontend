import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { buildCsp, cspFrameAncestors, cspHeaderName, generateNonce } from '@/lib/csp';

// Per-request CSP nonce (Next 16 Proxy, formerly middleware). Generates a
// fresh nonce for every request, forwards it on the `x-nonce` request header
// so Next stamps its own <script> tags, and sets the CSP response header with
// the nonce already substituted (no `{{NONCE}}` placeholder survives).
export function proxy(request: NextRequest) {
  const nonce = generateNonce();

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set(cspHeaderName(), buildCsp(cspFrameAncestors(request.nextUrl.pathname), nonce));
  return response;
}

export const config = {
  // Match every route (same coverage as the old next.config headers rule):
  // pages, /embed/*, API routes and static assets all carry the CSP header.
  // Prefetches from next/link are skipped so they do not generate a nonce
  // that never reaches a document.
  matcher: [
    {
      source: '/((?!_next/static|_next/image|favicon.ico).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
