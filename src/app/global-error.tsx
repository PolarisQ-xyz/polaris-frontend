'use client';

import ErrorPage from './error';
import './globals.css';

/** Replaces the root layout when the layout itself fails, so it brings its own document and styles. */
export default function GlobalError(props: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body>
        <title>This page didn’t load · Polaris</title>
        <ErrorPage {...props} />
      </body>
    </html>
  );
}
