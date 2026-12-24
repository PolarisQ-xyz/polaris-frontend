'use client';

import { messageFromApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';

/**
 * Shown in place of an admin page's content when its query has failed and
 * there is no last-good data to fall back on. Pages must check this before
 * their loading and empty branches, so a failure never looks like "stuck" or
 * "nothing here".
 */
export function AdminQueryError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div role="alert" className="space-y-3">
      <p className="text-sm text-[var(--no)] break-all">{messageFromApiError(error)}</p>
      <Button size="sm" variant="outline" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}
