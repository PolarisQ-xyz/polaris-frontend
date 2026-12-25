import { renderPwaIcon } from '@/lib/pwa-icon';

// iOS ignores the web manifest's icons and uses this apple-touch-icon for the
// home screen. It applies its own rounded mask, so no extra inset is needed.
export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
  return renderPwaIcon(180, 0.16);
}
