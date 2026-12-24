// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WatchedMarket } from './api';
import { act, renderHook, sleep, waitFor } from './test-utils/render-hook';
import { useNextRound } from './use-next-round';

vi.mock('./api', () => ({ api: { listMarketsForFeed: vi.fn() } }));
vi.mock('./format', () => ({ RESOLUTION_POLL_MS: 20 }));

const { api } = await import('./api');
const listMarketsForFeed = vi.mocked(api.listMarketsForFeed);

// Mirrors the hook's bounded polling window (10 minutes).
const WINDOW_MS = 10 * 60 * 1000;
// Mirrors the hook's backoff cap (30s).
const MAX_BACKOFF_MS = 30_000;

function market(overrides: Partial<WatchedMarket>): WatchedMarket {
  return {
    contractId: 'C',
    strikePriceCents: '100',
    expiry: 0,
    gracePeriodSecs: 0,
    feedId: 1,
    status: 'watching',
    createdAt: 1_000,
    updatedAt: 1_000,
    ...overrides,
  };
}

const resolved = market({ contractId: 'CUR', status: 'settled', createdAt: 1_000 });

describe('useNextRound', () => {
  let unmount: (() => void) | undefined;
  beforeEach(() => listMarketsForFeed.mockReset());
  afterEach(() => unmount?.());

  it('is disabled (never fetches) while the market is still open', async () => {
    const r = renderHook(() => useNextRound(market({ status: 'watching' })));
    unmount = r.unmount;
    await sleep(80);
    expect(listMarketsForFeed).not.toHaveBeenCalled();
    expect(r.result.current).toBeUndefined();
  });

  it('is disabled (never fetches) for pending and settling markets', async () => {
    for (const status of ['pending', 'settling'] as const) {
      listMarketsForFeed.mockReset();
      const r = renderHook(() => useNextRound(market({ status })));
      await sleep(80);
      expect(listMarketsForFeed).not.toHaveBeenCalled();
      expect(r.result.current).toBeUndefined();
      r.unmount();
    }
  });

  it('keeps polling while a resolved market has no successor', async () => {
    listMarketsForFeed.mockResolvedValue([resolved]);
    const r = renderHook(() => useNextRound(resolved));
    unmount = r.unmount;
    await waitFor(() => expect(listMarketsForFeed.mock.calls.length).toBeGreaterThanOrEqual(3));
    expect(listMarketsForFeed).toHaveBeenCalledWith(1);
    expect(r.result.current).toBeUndefined();
  });

  it('polls for cancelled markets too', async () => {
    const cancelled = market({ contractId: 'CUR', status: 'cancelled', createdAt: 1_000 });
    listMarketsForFeed.mockResolvedValue([cancelled]);
    const r = renderHook(() => useNextRound(cancelled));
    unmount = r.unmount;
    await waitFor(() => expect(listMarketsForFeed.mock.calls.length).toBeGreaterThanOrEqual(2));
    expect(r.result.current).toBeUndefined();
  });

  it('returns the successor once present and stops polling', async () => {
    const next = market({ contractId: 'NEXT', createdAt: 2_000 });
    listMarketsForFeed.mockResolvedValue([resolved, next]);
    const r = renderHook(() => useNextRound(resolved));
    unmount = r.unmount;
    await waitFor(() => expect(r.result.current?.contractId).toBe('NEXT'));
    const calls = listMarketsForFeed.mock.calls.length;
    await sleep(100);
    expect(listMarketsForFeed.mock.calls.length).toBe(calls);
  });

  it('ignores watching markets created before (or with) the resolved one', async () => {
    const older = market({ contractId: 'OLD', createdAt: 500 });
    const same = market({ contractId: 'SAME', createdAt: 1_000 });
    const settledNewer = market({ contractId: 'DONE', status: 'settled', createdAt: 3_000 });
    listMarketsForFeed.mockResolvedValue([older, same, settledNewer, resolved]);
    const r = renderHook(() => useNextRound(resolved));
    unmount = r.unmount;
    await waitFor(() => expect(listMarketsForFeed.mock.calls.length).toBeGreaterThanOrEqual(2));
    expect(r.result.current).toBeUndefined();
  });

  describe('bounded polling window (fake timers)', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(1_000);
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('makes no requests for a market that has been terminal longer than the window', async () => {
      const stale = market({
        contractId: 'CUR',
        status: 'settled',
        createdAt: 1_000,
        updatedAt: 1_000,
      });
      listMarketsForFeed.mockResolvedValue([stale]);
      // Advance the clock well past the window before mounting.
      vi.setSystemTime(1_000 + WINDOW_MS + 60_000);

      const r = renderHook(() => useNextRound(stale));
      unmount = r.unmount;

      await act(async () => {
        await vi.advanceTimersByTimeAsync(MAX_BACKOFF_MS * 4);
      });

      expect(listMarketsForFeed).not.toHaveBeenCalled();
      expect(r.result.current).toBeUndefined();
    });

    it('detects a successor created within the window', async () => {
      const next = market({ contractId: 'NEXT', createdAt: 2_000 });
      listMarketsForFeed.mockResolvedValueOnce([resolved]).mockResolvedValue([resolved, next]);

      const r = renderHook(() => useNextRound(resolved));
      unmount = r.unmount;

      await act(async () => {
        await vi.advanceTimersByTimeAsync(20);
      });
      expect(r.result.current).toBeUndefined();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(20);
      });
      expect(r.result.current?.contractId).toBe('NEXT');
    });

    it('stops polling after the backoff window elapses', async () => {
      listMarketsForFeed.mockResolvedValue([resolved]);

      const r = renderHook(() => useNextRound(resolved));
      unmount = r.unmount;

      // Run through the entire window plus a generous margin.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(WINDOW_MS + MAX_BACKOFF_MS * 4);
      });

      const calls = listMarketsForFeed.mock.calls.length;
      expect(calls).toBeGreaterThan(0);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(MAX_BACKOFF_MS * 10);
      });

      expect(listMarketsForFeed.mock.calls.length).toBe(calls);
      expect(r.result.current).toBeUndefined();
    });
  });
});
