// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render } from '@/test/render';
import { MobileTradeSheet } from './mobile-trade-sheet';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('measures when the sheet appears, updates on resize and releases the observer', async () => {
  let resize!: () => void;
  const disconnect = vi.fn();
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) { resize = callback; }
    observe() {}
    disconnect = disconnect;
  });
  const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(240);
  const { container, rerender } = await render(<p>Loading</p>);
  await rerender(<MobileTradeSheet trade={<button>Buy</button>}>Market</MobileTradeSheet>);
  const grid = container.firstElementChild as HTMLElement;
  expect(grid.style.getPropertyValue('--trade-sheet-height')).toBe('240px');
  height.mockReturnValue(320);
  resize();
  expect(grid.style.getPropertyValue('--trade-sheet-height')).toBe('320px');
  await rerender(<p>Loading</p>);
  expect(disconnect).toHaveBeenCalledOnce();
  expect(grid.style.getPropertyValue('--trade-sheet-height')).toBe('');
});
