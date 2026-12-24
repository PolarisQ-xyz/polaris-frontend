// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, click, render } from '@/test/render';
import { ChgCell, formatBpsChange, StarButton } from './market-list-row';

afterEach(cleanup);

describe('formatBpsChange / ChgCell', () => {
  it('renders a dash when there is no history (null)', async () => {
    const { container } = await render(<ChgCell yesBpsChange={null} />);
    expect(container.textContent).toBe('—');
  });

  it('keeps one decimal for sub-1% moves so they read as nonzero', () => {
    expect(formatBpsChange(40)).toBe('+0.4%');
    expect(formatBpsChange(-40)).toBe('-0.4%');
  });

  it('rounds moves of 1% or more to a whole percent', async () => {
    expect(formatBpsChange(250)).toBe('+3%');
    const { container } = await render(<ChgCell yesBpsChange={250} />);
    expect(container.textContent).toBe('+3%');
  });
});

describe('StarButton (#329)', () => {
  it('has a 44×44px tappable box (h-11 w-11) that does not shrink', async () => {
    const { container } = await render(
      <StarButton watched={false} onToggle={() => {}} label="XLM/USD ≥ $0.15" />,
    );
    const button = container.querySelector('button')!;
    const classes = button.className.split(/\s+/);
    expect(classes).toEqual(expect.arrayContaining(['h-11', 'w-11', 'shrink-0']));
    expect(classes).not.toContain('h-8');
    expect(classes).not.toContain('w-8');
  });

  it('toggles without navigating when it sits beside a row link', async () => {
    const onToggle = vi.fn();
    const onLinkClick = vi.fn((e: Event) => e.preventDefault());
    // Same structure as a `/markets` row: the star and the link are siblings.
    const { container } = await render(
      <div className="flex items-center">
        <StarButton watched={false} onToggle={onToggle} label="XLM/USD ≥ $0.15" />
        <a href="#market-C1">row</a>
      </div>,
    );
    const link = container.querySelector('a')!;
    link.addEventListener('click', onLinkClick);
    const button = container.querySelector('button')!;

    expect(button.closest('a')).toBeNull();
    expect(link.contains(button)).toBe(false);

    await click(button);
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onLinkClick).not.toHaveBeenCalled();
  });

  it('reports its state and names the market for screen readers', async () => {
    const { container, rerender } = await render(
      <StarButton watched={false} onToggle={() => {}} label="XLM/USD ≥ $0.15" />,
    );
    const button = container.querySelector('button')!;
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.getAttribute('aria-label')).toBe('Add XLM/USD ≥ $0.15 to watchlist');
    await rerender(<StarButton watched onToggle={() => {}} label="XLM/USD ≥ $0.15" />);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.getAttribute('aria-label')).toBe('Remove XLM/USD ≥ $0.15 from watchlist');
  });
});
