/** Fallback when NEXT_PUBLIC_SITE_URL is unset: the current public deployment. */
const DEFAULT_SITE_URL = 'https://polaris-frontend-iota.vercel.app';

/**
 * The public origin used for canonical URLs, the sitemap, link previews and
 * the embed snippet. Throws on a malformed value so a typo fails the build
 * instead of shipping broken canonical links.
 */
export function resolveSiteUrl(raw: string | undefined): string {
  const value = raw?.trim() || DEFAULT_SITE_URL;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`NEXT_PUBLIC_SITE_URL is not a valid URL: "${value}"`);
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(`NEXT_PUBLIC_SITE_URL must be an http(s) URL: "${value}"`);
  }
  return url.origin;
}

export const siteUrl = resolveSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);

export const siteDescription =
  'Yes-or-no markets on the price of XLM. A public beta on the Stellar test network, played with free test XLM that has no real value.';

export const githubUrl = 'https://github.com/PolarisQ-xyz';
