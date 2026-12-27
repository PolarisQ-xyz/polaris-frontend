import { describe, expect, it } from 'vitest';
import robots from './robots';
import { resolveSiteUrl, siteUrl } from './site-config';
import sitemap from './sitemap';

describe('resolveSiteUrl', () => {
  it('uses the configured origin, without a path or trailing slash', () => {
    expect(resolveSiteUrl('https://polaris.example/app/')).toBe('https://polaris.example');
  });

  it.each([undefined, '', '  '])('falls back to the public deployment for %j', (raw) => {
    expect(resolveSiteUrl(raw)).toMatch(/^https:\/\/[^/]+$/);
  });

  it.each(['polaris.example', 'ftp://polaris.example'])('throws on %j', (raw) => {
    expect(() => resolveSiteUrl(raw)).toThrow(/NEXT_PUBLIC_SITE_URL/);
  });
});

describe('crawler files', () => {
  it('lists the public pages and leaves out admin and embeds', () => {
    const urls = sitemap().map((entry) => entry.url);
    expect(urls).toContain(`${siteUrl}/`);
    expect(urls).toContain(`${siteUrl}/privacy`);
    expect(urls.join()).not.toMatch(/admin|embed/);
    expect(robots().sitemap).toBe(`${siteUrl}/sitemap.xml`);
  });
});
