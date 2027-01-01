import { ImageResponse } from 'next/og';
import { PWA_ACCENT, PWA_STAR } from '@/lib/pwa-icon';

export const alt = 'Polaris: how sure are you? Learn how chance works, with free test money';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 80,
          color: '#ffffff',
          background: PWA_ACCENT,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 24, fontSize: 48 }}>
          <svg width={72} height={72} viewBox="0 0 100 100">
            <path d="M50 6 L94 50 L50 94 L6 50 Z" fill="none" stroke="#ffffff" strokeWidth="7" strokeLinejoin="round" />
            <path d="M50 28 L72 50 L50 72 L28 50 Z" fill={PWA_STAR} />
          </svg>
          Polaris
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', fontSize: 124, fontWeight: 700, lineHeight: 1.1 }}>
          <span>How sure</span>
          <span>are you?</span>
        </div>
        <div style={{ display: 'flex', fontSize: 34 }}>Learn how chance works by making forecasts. Free test money.</div>
      </div>
    ),
    size,
  );
}
