import { type HTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Button } from './button';
import { Card, CardBody } from './card';

export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden className={cn('rounded-lg bg-[var(--surface-2)] motion-safe:animate-pulse', className)} {...props} />;
}

/** Skeletons are invisible to screen readers, so each loading region says so once. */
export function Loading({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div role="status" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

export function ErrorState({ title, detail, onRetry, retrying }: { title: string; detail?: string; onRetry: () => void; retrying?: boolean }) {
  return (
    <Card>
      <CardBody>
        <div role="alert">
          <p className="font-semibold">{title}</p>
          {detail && <p className="mt-1 text-sm text-[var(--muted)]">{detail}</p>}
        </div>
        <Button variant="outline" className="mt-4" onClick={onRetry} disabled={retrying}>
          {retrying ? 'Trying…' : 'Try again'}
        </Button>
      </CardBody>
    </Card>
  );
}

export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardBody className="py-8 text-center">
        <p className="text-lg font-semibold">{title}</p>
        <div className="mt-2 text-sm text-[var(--muted)]">{children}</div>
      </CardBody>
    </Card>
  );
}
