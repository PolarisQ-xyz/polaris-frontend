'use client';

import { useCallback, useRef } from 'react';

export function useTradeSheetHeight() {
  const observerRef = useRef<ResizeObserver | null>(null);

  return useCallback((element: HTMLDivElement | null) => {
    observerRef.current?.disconnect();
    observerRef.current = null;

    if (!element) {
      document.documentElement.style.removeProperty('--trade-sheet-height');
      return;
    }

    const update = () => {
      document.documentElement.style.setProperty('--trade-sheet-height', `${element.offsetHeight}px`);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    observerRef.current = observer;
  }, []);
}
