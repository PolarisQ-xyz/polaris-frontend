'use client';

import { useSyncExternalStore } from 'react';

const never = () => () => {};

/**
 * Keeps the app out of other sites' frames, where disguised clicks could
 * place a trade. The response headers already refuse to load these pages in
 * a frame, but not to reach them by a link from a page that may be framed.
 */
export function NotFramed({ children }: { children: React.ReactNode }) {
  const framed = useSyncExternalStore(
    never,
    () => window.self !== window.top,
    () => false,
  );
  if (!framed) return children;
  return (
    <p className="p-6 text-center text-sm">
      <a href="/trade" target="_blank" rel="noopener noreferrer" className="font-semibold text-[var(--accent-ink)] underline">
        Open Polaris in its own tab
      </a>
    </p>
  );
}
