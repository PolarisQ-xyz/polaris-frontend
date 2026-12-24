'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

// useLayoutEffect runs before paint on the client, so the hidden state is
// applied before the first frame; on the server it is a no-op.
const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * Fades + lifts a section in as it enters the viewport. Content is visible
 * by default (server HTML and no-JS), and only hidden after mount when the
 * entrance animation will actually run. Respects prefers-reduced-motion
 * (never hidden, no animation) and unobserves after the first reveal — this
 * is a one-time entrance, not a repeating scroll gimmick.
 */
export function Reveal({
  children,
  delayMs = 0,
  className,
}: {
  children: ReactNode;
  delayMs?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Initial state is identical on server and client, so there is no hydration
  // mismatch. 'shown' is the no-JS and reduced-motion state.
  const [phase, setPhase] = useState<'shown' | 'pending'>('shown');

  useIsomorphicLayoutEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = ref.current;
    if (!el) return;

    // Hide before first paint; this is the one state change that must happen
    // in an effect because it depends on client-only matchMedia/layout.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPhase('pending');
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setPhase('shown');
          observer.unobserve(el);
        }
      },
      { threshold: 0.15, rootMargin: '0px 0px -40px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const hidden = phase === 'pending';

  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: hidden ? 0 : 1,
        transform: hidden ? 'translateY(16px)' : 'translateY(0)',
        transition: `opacity 0.6s ease ${delayMs}ms, transform 0.6s ease ${delayMs}ms`,
      }}
    >
      {children}
    </div>
  );
}
