/** Matches the shape `headers()` in next.config.ts returns. */
export interface HeaderRule {
  source: string;
  headers: { key: string; value: string }[];
}

interface Options {
  /** Base URL of polaris-oracle, the only other origin the browser may call. */
  oracleUrl: string;
  /** `next dev` needs eval, inline <style> and a websocket. */
  isDev?: boolean;
}

/** A Stellar contract address. */
const CONTRACT_ID = 'C[A-Z2-7]{55}';

function originOf(oracleUrl: string): string {
  let url: URL | undefined;
  try {
    url = new URL(oracleUrl);
  } catch {
    // Reported below.
  }
  if (!url || !/^https?:$/.test(url.protocol)) {
    // Fail the build. Shipping a CSP that blocks the API would break every page.
    throw new Error(`NEXT_PUBLIC_ORACLE_URL must be an http(s) URL, got "${oracleUrl}"`);
  }
  return url.origin;
}

/**
 * `script-src` allows inline scripts because Next.js puts inline scripts in
 * every page. Blocking them needs a per-request nonce, which would make every
 * static page dynamic. What this policy still stops: scripts from other
 * origins, inline event handlers, eval, and requests to unknown origins.
 *
 * Styles are stricter: no inline <style> elements, only `style` attributes,
 * which React components use for computed widths and gradients.
 */
export function contentSecurityPolicy({
  oracleUrl,
  isDev = false,
  frameable = false,
}: Options & { frameable?: boolean }): string {
  const directives: [string, ...string[]][] = [
    ['default-src', "'self'"],
    ['script-src', "'self'", "'unsafe-inline'", ...(isDev ? ["'unsafe-eval'"] : [])],
    ['script-src-attr', "'none'"],
    // The first line is for browsers without the -elem and -attr directives.
    ['style-src', "'self'", "'unsafe-inline'"],
    ['style-src-elem', "'self'", ...(isDev ? ["'unsafe-inline'"] : [])],
    ['style-src-attr', "'unsafe-inline'"],
    ['img-src', "'self'", 'data:', 'blob:'],
    ['connect-src', "'self'", originOf(oracleUrl), ...(isDev ? ['ws:'] : [])],
    // The landing page frames our own /embed.
    ['frame-src', "'self'"],
    ['object-src', "'none'"],
    ['base-uri', "'none'"],
    ['form-action', "'self'"],
  ];
  if (!frameable) directives.push(['frame-ancestors', "'none'"]);
  return directives.map((d) => d.join(' ')).join('; ');
}

/**
 * Header rules for next.config.ts. The two sources never overlap, so a page
 * gets exactly one policy. Only `/embed/<contract id>` may be framed, by any
 * site: that is what the widget is for. Anything looser also lets sites frame
 * the "not found" page, whose links lead into the app without a page load and
 * so without these headers; `NotFramed` is the second line of defence.
 *
 * `publickey-credentials-*=(self)` is enough for the widget too. A page that
 * frames it grants the permission with the iframe's `allow` attribute; this
 * header only has to not take it away.
 */
export function securityHeaders(options: Options): HeaderRule[] {
  const common = [
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    {
      key: 'Permissions-Policy',
      value: [
        'publickey-credentials-get=(self)',
        'publickey-credentials-create=(self)',
        'camera=()',
        'geolocation=()',
        'microphone=()',
        'payment=()',
        'usb=()',
      ].join(', '),
    },
  ];
  const csp = (frameable: boolean) => ({
    key: 'Content-Security-Policy',
    value: contentSecurityPolicy({ ...options, frameable }),
  });

  return [
    {
      source: `/((?!embed/${CONTRACT_ID}$).*)`,
      headers: [...common, csp(false), { key: 'X-Frame-Options', value: 'DENY' }],
    },
    { source: `/embed/:id(${CONTRACT_ID})`, headers: [...common, csp(true)] },
  ];
}
