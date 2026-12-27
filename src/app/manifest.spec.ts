import { describe, expect, it } from 'vitest';
import manifest from './manifest';

/**
 * Chrome's install criteria and iOS/Android home-screen behaviour depend on
 * these exact fields; a typo silently makes the app non-installable.
 */
describe('web app manifest', () => {
  const m = manifest();

  it('opens full-screen from the home screen', () => {
    expect(m.display).toBe('standalone');
  });

  it('has a name, short name and an in-scope start URL', () => {
    expect(m.name).toBeTruthy();
    expect(m.short_name).toBeTruthy();
    expect(m.short_name!.length).toBeLessThanOrEqual(12); // fits under a home-screen icon
    expect(m.start_url!.startsWith(m.scope ?? '/')).toBe(true);
  });

  it('opens on the app, not the landing page', () => {
    expect(m.start_url).toBe('/trade');
  });

  it('ships 192px and 512px icons plus a maskable icon, all served by the pwa-icon route', () => {
    const icons = m.icons ?? [];
    const sizes = icons.map((i) => i.sizes);
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');
    expect(icons.some((i) => i.purpose === 'maskable')).toBe(true);
    for (const icon of icons) {
      expect(icon.type).toBe('image/png');
      expect(icon.src).toMatch(/^\/pwa-icon\/(192|512|maskable-512)$/);
    }
  });

  it('uses opaque hex colours for theme and background', () => {
    expect(m.theme_color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(m.background_color).toMatch(/^#[0-9a-f]{6}$/i);
  });
});
