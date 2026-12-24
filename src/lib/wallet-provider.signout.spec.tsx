// @vitest-environment jsdom
// Sign-out behaviour (#112, #113). Ported from the former
// wallet-provider.spec.ts onto the in-repo render helpers (no
// @testing-library dependency) and aligned with the provider's real API:
// `wallet.kind`, connectFreighter(), and the `polaris.signedOut` flag.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { cleanup, click, flush, render } from '@/test/render';
import { waitFor } from '@/lib/test-utils/render-hook';

vi.mock('./freighter-wallet', () => ({
  connectFreighter: vi.fn(),
  getConnectedAddress: vi.fn(),
  isFreighterAvailable: vi.fn(),
}));
vi.mock('./api', () => ({
  api: {
    emailLogout: vi.fn(),
    getEmailSession: vi.fn(),
    requestEmailCode: vi.fn(),
    verifyEmailCode: vi.fn(),
  },
  messageFromApiError: (err: unknown) => (err as Error).message,
}));

import { connectFreighter, getConnectedAddress, isFreighterAvailable } from './freighter-wallet';
import { api } from './api';
import { WalletProvider, useWallet } from './wallet-provider';

const SIGNED_OUT_KEY = 'polaris.signedOut';
const FREIGHTER_ADDRESS = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
const EMAIL_ADDRESS = 'GEMAILAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';

function TestConsumer() {
  const wallet = useWallet();
  return (
    <div>
      <span data-testid="wallet-kind">{wallet.wallet ? wallet.wallet.kind : 'none'}</span>
      <span data-testid="wallet-address">{wallet.wallet ? wallet.wallet.address : 'none'}</span>
      <span data-testid="error">{wallet.error ?? 'no-error'}</span>
      <button data-testid="connect-freighter" onClick={() => void wallet.connectWallet()}>
        connect
      </button>
      <button data-testid="logout" onClick={() => void wallet.logout()}>
        logout
      </button>
    </div>
  );
}

const byTestId = (id: string): HTMLElement => {
  const el = document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
  if (!el) throw new Error(`no element with data-testid="${id}"`);
  return el;
};
const kind = () => byTestId('wallet-kind').textContent;
const address = () => byTestId('wallet-address').textContent;

async function renderProvider() {
  await render(
    <WalletProvider>
      <TestConsumer />
    </WalletProvider>,
  );
  await flush();
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  vi.mocked(isFreighterAvailable).mockResolvedValue(true as never);
  vi.mocked(getConnectedAddress).mockResolvedValue(null as never);
  vi.mocked(connectFreighter).mockResolvedValue(FREIGHTER_ADDRESS as never);
  vi.mocked(api.getEmailSession).mockRejectedValue(new Error('no session'));
  vi.mocked(api.emailLogout).mockResolvedValue(undefined as never);
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe('Freighter sign-out persistence', () => {
  it('sets the signed-out flag on logout and does not silently restore on remount', async () => {
    vi.mocked(getConnectedAddress).mockResolvedValue(FREIGHTER_ADDRESS as never);
    await renderProvider();
    await waitFor(() => expect(kind()).toBe('freighter'));
    expect(address()).toBe(FREIGHTER_ADDRESS);

    await click(byTestId('logout'));
    await waitFor(() => expect(kind()).toBe('none'));
    expect(window.localStorage.getItem(SIGNED_OUT_KEY)).toBe('1');

    // Remount (reload / new tab): Freighter still reports the address, but
    // the flag suppresses the silent restore.
    cleanup();
    await renderProvider();
    expect(kind()).toBe('none');
    expect(address()).toBe('none');
  });

  it('clears the signed-out flag and restores the wallet on explicit connect', async () => {
    window.localStorage.setItem(SIGNED_OUT_KEY, '1');
    vi.mocked(getConnectedAddress).mockResolvedValue(FREIGHTER_ADDRESS as never);
    await renderProvider();
    expect(kind()).toBe('none');

    await click(byTestId('connect-freighter'));
    await waitFor(() => expect(kind()).toBe('freighter'));
    expect(address()).toBe(FREIGHTER_ADDRESS);
    expect(connectFreighter).toHaveBeenCalled();
    expect(window.localStorage.getItem(SIGNED_OUT_KEY)).toBeNull();
  });
});

describe('email sign-out', () => {
  it('only clears local state after api.emailLogout() resolves', async () => {
    vi.mocked(api.getEmailSession).mockResolvedValue({ address: EMAIL_ADDRESS } as never);
    let resolveLogout: (value: unknown) => void = () => {};
    vi.mocked(api.emailLogout).mockImplementation(
      () => new Promise((resolve) => (resolveLogout = resolve)) as never,
    );
    await renderProvider();
    await waitFor(() => expect(kind()).toBe('email'));

    await click(byTestId('logout'));
    // Still signed in while the backend call is pending.
    expect(kind()).toBe('email');
    expect(address()).toBe(EMAIL_ADDRESS);

    await act(async () => {
      resolveLogout(undefined);
      await Promise.resolve();
    });
    await waitFor(() => expect(kind()).toBe('none'));
    expect(address()).toBe('none');
    expect(api.emailLogout).toHaveBeenCalledTimes(1);
  });

  it('keeps the wallet signed in with a retryable error when api.emailLogout() rejects', async () => {
    vi.mocked(api.getEmailSession).mockResolvedValue({ address: EMAIL_ADDRESS } as never);
    vi.mocked(api.emailLogout).mockRejectedValue(new Error('backend blip'));
    await renderProvider();
    await waitFor(() => expect(kind()).toBe('email'));

    await click(byTestId('logout'));
    await waitFor(() => expect(api.emailLogout).toHaveBeenCalledTimes(1));
    expect(kind()).toBe('email');
    expect(address()).toBe(EMAIL_ADDRESS);
    expect(byTestId('error').textContent).not.toBe('no-error');

    vi.mocked(api.emailLogout).mockResolvedValue(undefined as never);
    await click(byTestId('logout'));
    await waitFor(() => expect(kind()).toBe('none'));
    expect(address()).toBe('none');
    expect(api.emailLogout).toHaveBeenCalledTimes(2);
  });
});
