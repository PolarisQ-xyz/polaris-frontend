import { describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ redirect: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: m.redirect }));

import CreateRedirectPage from './page';

describe('/create (#323)', () => {
  it('redirects to /admin/create', () => {
    CreateRedirectPage();
    expect(m.redirect).toHaveBeenCalledWith('/admin/create');
  });
});
