import { cn } from '@/lib/cn';

/**
 * Says that this is a test network and the funds are worthless. No hooks, so
 * it works in both Server and Client Components.
 */
export function TestnetNotice({ className }: { className?: string }) {
  return (
    <aside
      aria-label="Test network notice"
      className={cn(
        'border-b border-[var(--line)] bg-[var(--warn-soft)] px-4 py-2 text-center text-xs leading-relaxed text-[var(--ink)]',
        className,
      )}
    >
      <strong className="font-semibold">Test network.</strong> All XLM here is free test money with
      no real value. Never send real funds.
    </aside>
  );
}
