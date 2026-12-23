import { type ComponentProps } from 'react';
import { cn } from '@/lib/cn';

/** `ComponentProps<'div'>` (not `HTMLAttributes`) so callers can pass `ref` — a plain prop on function components in React 19. */
export function Card({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('rounded-2xl border border-[var(--line)] bg-[var(--surface)] shadow-sm', className)}
      {...props}
    />
  );
}

export function CardBody({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('p-5', className)} {...props} />;
}
