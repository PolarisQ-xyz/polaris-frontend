import type { MetadataRoute } from 'next';
import { PWA_ACCENT, PWA_BACKGROUND } from '@/lib/pwa-icon';

/** Makes Polaris installable to the home screen (Android and desktop Chrome; iOS uses apple-icon + appleWebApp metadata). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Polaris',
    short_name: 'Polaris',
    description: 'A trustless prediction market on XLM/USD, settled by Pyth Lazer.',
    start_url: '/markets',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: PWA_BACKGROUND,
    theme_color: PWA_ACCENT,
    icons: [
      { src: '/pwa-icon/192', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/pwa-icon/512', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/pwa-icon/maskable-512', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
