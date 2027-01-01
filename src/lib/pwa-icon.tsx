import { ImageResponse } from 'next/og';

/** Brand colours, matching `--accent` / `--bg` in globals.css. */
export const PWA_ACCENT = '#1d4ed8';
/** `--star` in globals.css. */
export const PWA_STAR = '#ffd43b';
export const PWA_BACKGROUND = '#f7f8fa';

/**
 * The app icon: the header logo (src/components/logo.tsx, in white and yellow on the accent colour), drawn as SVG so it doesn't depend on a font.
 * Generated at build time, so the repo carries no binary icon files.
 *
 * `inset` is the share of the canvas kept clear around the star. Maskable
 * icons need about 20% (the OS may crop to a circle); regular icons use less.
 */
export function renderPwaIcon(size: number, inset: number) {
  const star = Math.round(size * (1 - inset * 2));
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: PWA_ACCENT,
        }}
      >
        <svg width={star} height={star} viewBox="0 0 100 100">
          <path d="M50 6 L94 50 L50 94 L6 50 Z" fill="none" stroke="#ffffff" strokeWidth="7" strokeLinejoin="round" />
          <path d="M50 28 L72 50 L50 72 L28 50 Z" fill={PWA_STAR} />
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
}
