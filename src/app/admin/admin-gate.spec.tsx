// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import AdminLayout from './layout';
import { cleanup, render } from '@/test/render';

const m = vi.hoisted(() => ({ ctx: {} as Record<string, unknown> }));

vi.mock('@/lib/admin-key-provider', () => ({
  AdminKeyProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useAdminKey: () => m.ctx,
}));
vi.mock('@/components/admin/admin-sidebar', () => ({ AdminSidebar: () => null }));

afterEach(cleanup);

describe('admin gate key input', () => {
  it('has an accessible "Admin key" label and discourages password managers', async () => {
    m.ctx = { adminKey: '', setAdminKey: vi.fn(), status: 'missing' };
    await render(<AdminLayout>x</AdminLayout>);
    const input = document.getElementById('admin-key') as HTMLInputElement;
    expect(input).not.toBeNull();
    expect(document.querySelector('label[for="admin-key"]')?.textContent).toBe('Admin key');
    expect(input.getAttribute('autocomplete')).toBe('off');
    expect(input.getAttribute('aria-invalid')).toBe('false');
    expect(document.querySelector('[role="alert"]')).toBeNull();
  });

  it('links the rejection alert to the input', async () => {
    m.ctx = { adminKey: 'bad', setAdminKey: vi.fn(), status: 'invalid' };
    await render(<AdminLayout>x</AdminLayout>);
    const input = document.getElementById('admin-key')!;
    const alert = document.querySelector('[role="alert"]')!;
    expect(alert.textContent).toContain('rejected');
    expect(alert.id).toBe('admin-key-error');
    expect(input.getAttribute('aria-describedby')).toBe('admin-key-error');
    expect(input.getAttribute('aria-invalid')).toBe('true');
  });
});
