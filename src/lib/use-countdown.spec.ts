// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from './test-utils/render-hook';
import { useCountdown } from './use-countdown';

const NOW = Date.UTC(2026, 0, 1, 0, 0, 0);
const nowSecs = NOW / 1000;

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

describe('useCountdown', () => {
  let unmount: (() => void) | undefined;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    unmount?.();
    unmount = undefined;
    vi.useRealTimers();
  });

  it('returns an empty string and starts no interval for undefined', () => {
    const hook = renderHook(() => useCountdown(undefined));
    unmount = hook.unmount;
    expect(hook.result.current).toBe('');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ticks every minute when more than an hour remains', () => {
    const hook = renderHook(() => useCountdown(nowSecs + 2 * 3600));
    unmount = hook.unmount;
    expect(hook.result.current).toBe('2h 0m');
    expect(vi.getTimerCount()).toBe(1);

    advance(59_000);
    expect(hook.result.current).toBe('2h 0m');
    advance(1_000);
    expect(hook.result.current).toBe('1h 59m');
  });

  it('ticks every second when less than an hour remains', () => {
    const hook = renderHook(() => useCountdown(nowSecs + 30));
    unmount = hook.unmount;
    expect(hook.result.current).toBe('30s');
    expect(vi.getTimerCount()).toBe(1);

    advance(1_000);
    expect(hook.result.current).toBe('29s');
    advance(1_000);
    expect(hook.result.current).toBe('28s');
  });

  it('switches from minute to second ticks when entering the last hour', () => {
    const hook = renderHook(() => useCountdown(nowSecs + 3600 + 90));
    unmount = hook.unmount;

    advance(60_000); // 30s over the hour; still on the minute interval
    advance(60_000); // now inside the final hour, interval re-created at 1s
    const before = hook.result.current;
    advance(1_000);
    expect(hook.result.current).not.toBe(before);
  });

  it('shows expired and clears the interval once the expiry passes', () => {
    const hook = renderHook(() => useCountdown(nowSecs + 3));
    unmount = hook.unmount;
    expect(vi.getTimerCount()).toBe(1);

    advance(3_000);
    expect(hook.result.current).toBe('expired');
    expect(vi.getTimerCount()).toBe(0);
  });
});
