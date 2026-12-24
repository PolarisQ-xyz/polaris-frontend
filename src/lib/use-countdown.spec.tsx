// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { cleanup, render } from '@/test/render';
import { useCountdown } from './use-countdown';

const START = Date.UTC(2026, 0, 1, 12, 0, 0);
const secs = (ms: number) => Math.floor(ms / 1000);

function Probe({ expiry }: { expiry: number | undefined }) {
  return <span>{useCountdown(expiry)}</span>;
}
const label = () => document.querySelector('span')?.textContent;

async function advance(ms: number) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers({ now: START });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('useCountdown', () => {
  it('is empty and runs no timer for a market that is not open', async () => {
    await render(<Probe expiry={undefined} />);
    expect(label()).toBe('');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ticks every second in the final hour', async () => {
    await render(<Probe expiry={secs(START + 90_000)} />);
    expect(label()).toBe('1m');
    await advance(31_000);
    expect(label()).toBe('59s');
    await advance(1_000);
    expect(label()).toBe('58s');
  });

  it('ticks every minute before the final hour', async () => {
    await render(<Probe expiry={secs(START + 2 * 3_600_000)} />);
    expect(label()).toBe('2h 0m');
    await advance(30_000);
    expect(label()).toBe('2h 0m');
    await advance(31_000);
    expect(label()).toBe('1h 59m');
  });

  it('shows "expired" and stops the timer once the expiry passes', async () => {
    await render(<Probe expiry={secs(START + 2_000)} />);
    await advance(3_000);
    expect(label()).toBe('expired');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('refreshes `now` right away when an expiry arrives after mount', async () => {
    const { rerender } = await render(<Probe expiry={undefined} />);
    // Time passes before the market loads; the stale mount-time `now` must not linger.
    vi.setSystemTime(START + 10 * 60_000);
    await rerender(<Probe expiry={secs(START + 10 * 60_000 + 30_000)} />);
    await advance(0);
    expect(label()).toBe('30s');
  });
});
