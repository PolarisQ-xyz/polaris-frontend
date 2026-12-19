// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, text } from '@/test/render';
import { ChgCell } from './page';

afterEach(cleanup);

describe('ChgCell', () => {
  it('renders a dash when there is no history (null)', async () => {
    await render(<ChgCell yesBpsChange={null} />);
    expect(text()).toContain('—');
  });

  it('renders a visibly nonzero value for sub-1% moves', async () => {
    const { container } = await render(<ChgCell yesBpsChange={40} />);
    expect(container.textContent).toMatch(/\+0\.4%/);
    expect(container.textContent?.trim()).not.toBe('+0%');
  });

  it('renders an integer percentage for moves of 1% or more', async () => {
    const { container } = await render(<ChgCell yesBpsChange={250} />);
    expect(container.textContent).toContain('+3%');
  });
});
