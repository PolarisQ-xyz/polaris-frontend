'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { errorStatus } from './api';

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 10_000,
            refetchOnWindowFocus: false,
            // A 4xx is an answer, not a hiccup: asking again only delays telling the user.
            retry: (failures, err) => {
              const status = errorStatus(err);
              return failures < 2 && !(status !== undefined && status >= 400 && status < 500);
            },
          },
        },
      }),
  );

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
