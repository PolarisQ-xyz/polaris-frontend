// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, click, flush, getButton, render, text, type } from '@/test/render';

vi.mock('next/navigation', () => ({ usePathname: () => '/admin' }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock('@/lib/api', () => ({
  api: { getAdminOverview: vi.fn().mockResolvedValue({}) },
  isUnauthorized: (err: unknown) => (err as { status?: number })?.status === 401,
}));

import AdminLayout from './layout';
import { qk } from '@/lib/query-keys';

let queryClient: QueryClient;
const mount = () =>
  render(
    <QueryClientProvider client={queryClient}>
      <AdminLayout>
        <p>dashboard body</p>
      </AdminLayout>
    </QueryClientProvider>,
  );

beforeEach(() => {
  window.sessionStorage.clear();
  queryClient = new QueryClient();
});
afterEach(cleanup);

describe('AdminLayout (#322)', () => {
  it('renders the sidebar alongside the page once the key is valid', async () => {
    window.sessionStorage.setItem('polaris.adminKey', 'secret');
    await mount();
    await flush();
    expect(document.querySelector('nav')).not.toBeNull();
    expect(text()).toContain('Polaris Admin');
    expect(text()).toContain('dashboard body');
  });

  it('"Sign out" returns to an empty key gate and drops admin data', async () => {
    window.sessionStorage.setItem('polaris.adminKey', 'secret');
    queryClient.setQueryData(qk.admin.overview('secret'), { totalMarkets: 1 });
    await mount();
    await flush();

    await click(getButton('Sign out'));

    expect(text()).not.toContain('dashboard body');
    expect(text()).toContain('Enter the admin key to continue.');
    const input = document.querySelector<HTMLInputElement>('input[type="password"]');
    expect(input?.value).toBe('');
    expect(window.sessionStorage.getItem('polaris.adminKey')).toBeNull();
    expect(queryClient.getQueryData(qk.admin.overview('secret'))).toBeUndefined();
  });

  it('after a typed key and sign-out, the field does not come back pre-filled', async () => {
    await mount();
    const input = document.querySelector<HTMLInputElement>('input[type="password"]')!;
    await type(input, 'typed-key');
    await click(getButton('Continue'));
    await flush();
    expect(text()).toContain('dashboard body');

    await click(getButton('Sign out'));
    expect(document.querySelector<HTMLInputElement>('input[type="password"]')?.value).toBe('');
  });
});
