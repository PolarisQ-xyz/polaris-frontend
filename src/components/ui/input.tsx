import { type InputHTMLAttributes, forwardRef } from 'react';
import { cn } from '@/lib/cn';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        // 16px on phones: iOS Safari zooms the page when a smaller input takes focus.
        'h-11 w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 text-base text-[var(--ink)] sm:text-sm',
        'placeholder:text-[var(--faint)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';
