import type { MetadataRoute } from 'next';
import { siteUrl } from './site-config';

/** Only stable pages. Single markets close within about a day, so they are left out. */
const PATHS = ['/', '/trade', '/markets', '/perpetuals', '/docs', '/terms', '/privacy'];

export default function sitemap(): MetadataRoute.Sitemap {
  return PATHS.map((path) => ({ url: `${siteUrl}${path}` }));
}
