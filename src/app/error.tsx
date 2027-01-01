'use client';

import { useEffect } from 'react';
import { StatusPage } from '@/components/landing/status-page';
import { buttonVariants } from '@/components/ui/button-variants';

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <StatusPage
      title="This page didn’t load"
      body="If you just made a trade, check your portfolio before you try it again."
    >
      <button type="button" onClick={() => retry()} className={buttonVariants({ variant: 'primary' })}>
        Try again
      </button>
      {/* A full page load on purpose: it also clears whatever state caused the error. */}
      <a href="/forecasts" className={buttonVariants({ variant: 'outline' })}>
        Open portfolio
      </a>
    </StatusPage>
  );
}
