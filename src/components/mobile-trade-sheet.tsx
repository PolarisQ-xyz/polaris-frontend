'use client';

import { useRef, type ReactNode } from 'react';
import { useMeasuredCssVar } from '@/lib/use-measured-css-var';

export function MobileTradeSheet({ children, trade }: { children: ReactNode; trade: ReactNode }) {
  const sheetRef = useRef<HTMLDivElement>(null);
  useMeasuredCssVar(sheetRef, '--trade-sheet-height');

  return (
    <div
      className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:pb-0"
      style={{ paddingBottom: 'calc(var(--trade-sheet-height, 14rem) + 1rem)' }}
    >
      <div className="lg:col-span-2">{children}</div>
      <div
        ref={sheetRef}
        className="fixed inset-x-0 bottom-0 z-20 border-t border-[var(--line)] bg-[var(--bg)] px-4 pt-3 shadow-[0_-8px_24px_rgba(0,0,0,0.12)] lg:static lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none"
        style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
      >
        {trade}
      </div>
    </div>
  );
}
