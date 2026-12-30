'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { loadFeaturedMarket } from './featured-market';

/** Runs only in the browser, so the static page never waits on the API. Every caller shares one request. */
export function useFeaturedMarket() {
  return useQuery({
    queryKey: ['landing', 'featured-market'],
    queryFn: () => loadFeaturedMarket(api.listMarkets),
    retry: 1,
    refetchInterval: 30_000,
  });
}
