import { cn } from '@/lib/cn';

/** The mark and the name. The mark is drawn, not typed, so it looks the same on every device. */
export function Logo({ small = false }: { small?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2 font-bold', small ? 'text-xs' : 'text-lg')}>
      <svg aria-hidden viewBox="0 0 100 100" className={small ? 'h-4 w-4' : 'h-6 w-6'}>
        <path d="M50 6 L94 50 L50 94 L6 50 Z" fill="none" stroke="var(--accent-ink)" strokeWidth="11" strokeLinejoin="round" />
        <path d="M50 30 L70 50 L50 70 L30 50 Z" fill="var(--star)" stroke="var(--accent-ink)" strokeWidth="4" strokeLinejoin="round" />
      </svg>
      Polaris
    </span>
  );
}
