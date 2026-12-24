// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, click, render } from '@/test/render';
import { useWatchlist, WATCHLIST_KEY } from './watchlist';
import { DISPLAY_CURRENCY_KEY, DisplayCurrencyProvider, useDisplayCurrency } from './display-currency';
import { createLocalStorageStore } from './local-storage-store';

/** What another tab's write looks like here: storage changes, then a `storage` event fires. */
function writeFromOtherTab(key: string, value: string) {
  window.localStorage.setItem(key, value);
  window.dispatchEvent(new StorageEvent('storage', { key, newValue: value }));
}

function WatchlistProbe() {
  const { ids, toggle } = useWatchlist();
  return (
    <div>
      <span data-testid="ids">{ids.join(',')}</span>
      <button type="button" onClick={() => toggle('CA')}>
        toggle CA
      </button>
    </div>
  );
}

function CurrencyProbe() {
  const { currency, setCurrency } = useDisplayCurrency();
  return (
    <div>
      <span data-testid="currency">{currency}</span>
      <button type="button" onClick={() => setCurrency('usd')}>
        usd
      </button>
    </div>
  );
}

const withCurrency = (ui: React.ReactNode) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { enabled: false } } })}>
    <DisplayCurrencyProvider>{ui}</DisplayCurrencyProvider>
  </QueryClientProvider>
);

const testId = (id: string) => document.querySelector(`[data-testid="${id}"]`)?.textContent;

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe('useWatchlist (#294)', () => {
  it('reads the stored list and follows changes made in another tab', async () => {
    window.localStorage.setItem(WATCHLIST_KEY, '["CA"]');
    await render(<WatchlistProbe />);
    expect(testId('ids')).toBe('CA');

    await act(async () => writeFromOtherTab(WATCHLIST_KEY, '["CA","CB"]'));
    expect(testId('ids')).toBe('CA,CB');
  });

  it('toggle updates this tab and storage, starting from the latest stored list', async () => {
    await render(<WatchlistProbe />);
    // Another tab added CB without this tab re-rendering in between.
    window.localStorage.setItem(WATCHLIST_KEY, '["CB"]');
    await click(document.querySelector('button'));
    expect(window.localStorage.getItem(WATCHLIST_KEY)).toBe('["CB","CA"]');
    expect(testId('ids')).toBe('CB,CA');
  });

  it('hydrates server markup (empty list) without a mismatch, then shows the stored list', async () => {
    const html = renderToString(<WatchlistProbe />);
    expect(html).toContain('data-testid="ids"></span>');

    window.localStorage.setItem(WATCHLIST_KEY, '["CA"]');
    const container = document.createElement('div');
    container.innerHTML = html;
    document.body.appendChild(container);
    const onRecoverableError = vi.fn();
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(container, <WatchlistProbe />, { onRecoverableError });
    });
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="ids"]')?.textContent).toBe('CA');
    act(() => root.unmount());
    container.remove();
  });
});

describe('DisplayCurrencyProvider (#294)', () => {
  it('starts on the stored preference and follows changes made in another tab', async () => {
    window.localStorage.setItem(DISPLAY_CURRENCY_KEY, 'stroops');
    await render(withCurrency(<CurrencyProbe />));
    expect(testId('currency')).toBe('stroops');

    await act(async () => writeFromOtherTab(DISPLAY_CURRENCY_KEY, 'usd'));
    expect(testId('currency')).toBe('usd');
  });

  it('falls back to the default for a missing or unknown stored value', async () => {
    window.localStorage.setItem(DISPLAY_CURRENCY_KEY, 'eur');
    await render(withCurrency(<CurrencyProbe />));
    expect(testId('currency')).toBe('xlm');
  });

  it('setCurrency updates this tab and persists', async () => {
    await render(withCurrency(<CurrencyProbe />));
    await click(document.querySelector('button'));
    expect(testId('currency')).toBe('usd');
    expect(window.localStorage.getItem(DISPLAY_CURRENCY_KEY)).toBe('usd');
  });
});

describe('createLocalStorageStore', () => {
  it('keeps a value in memory for this session when storage refuses the write', () => {
    const store = createLocalStorageStore('polaris.test');
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    store.set('kept');
    expect(store.getSnapshot()).toBe('kept');
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it('ignores storage events for other keys and stops notifying after unsubscribe', () => {
    const store = createLocalStorageStore('polaris.test');
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    writeFromOtherTab('polaris.other', 'x');
    expect(listener).not.toHaveBeenCalled();
    writeFromOtherTab('polaris.test', 'x');
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    writeFromOtherTab('polaris.test', 'y');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('server snapshot is always null', () => {
    expect(createLocalStorageStore('polaris.test').getServerSnapshot()).toBeNull();
  });
});
