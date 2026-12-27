import { useQuery } from '@tanstack/react-query';
import { api } from './api';

/**
 * Whether to offer email login. `undefined` while the answer is on its way,
 * so nothing flashes in and out. If the backend can't say (one that predates
 * `/config/public`, or a failed request) the answer is yes: a login that
 * turns out not to work explains itself, a hidden one just locks people out.
 */
export function useEmailLoginEnabled(): boolean | undefined {
  const { data, isError } = useQuery({
    queryKey: ['public-config'],
    queryFn: api.getPublicConfig,
    staleTime: Infinity,
  });
  return isError ? true : data?.emailLoginEnabled;
}
