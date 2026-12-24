// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, useEffect } from 'react';
import { cleanup, flush, render } from '@/test/render';

vi.mock('./freighter-wallet', () => ({
  connectFreighter: vi.fn(),
  getConnectedAddress: vi.fn(),
  isFreighterAvailable: vi.fn(),
}));
vi.mock('./api', () => ({
  api: {
    getEmailSession: vi.fn(),
    requestEmailCode: vi.fn(),
    verifyEmailCode: vi.fn(),
    emailLogout: vi.fn(),
  },
  messageFromApiError: (err: unknown) => (err as Error).message,
}));

import { connectFreighter, getConnectedAddress, isFreighterAvailable } from './freighter-wallet';
import { UserCancelledError } from './freighter-wallet';
import { api } from './api';
import { WalletProvider, useWallet } from './wallet-provider';

/** Mirrors `SIGNED_OUT_KEY` in wallet-provider.tsx (#112). */
const SIGNED_OUT_KEY = 'polaris.signedOut';

// The probe hands each committed context value out from an effect, not by
// assigning an outer variable during render (react-hooks/globals, #294).
let ctx: ReturnType<typeof useWallet>;
const capture = (value: ReturnType<typeof useWallet>) => {
  ctx = value;
};
function Probe() {
  const value = useWallet();
  useEffect(() => capture(value));
  return null;
}
const mount = () =>
  render(
    <WalletProvider>
      <Probe />
    </WalletProvider>,
  );

/** Mounts and lets the restore-on-mount promises settle. */
async function mountRestored() {
  await mount();
  await flush();
}

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

beforeEach(() => {
  window.localStorage.clear();
  vi.mocked(isFreighterAvailable).mockResolvedValue(true);
  vi.mocked(getConnectedAddress).mockResolvedValue(null as never);
  vi.mocked(api.getEmailSession).mockRejectedValue(new Error('no session'));
  vi.mocked(api.emailLogout).mockResolvedValue(undefined as never);
});
afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.clearAllMocks();
  window.localStorage.clear();
});

describe('WalletProvider restore precedence', () => {
  it('restores an authorized Freighter wallet and never consults the email session', async () => {
    vi.mocked(getConnectedAddress).mockResolvedValue('GFREIGHTER' as never);
    vi.mocked(api.getEmailSession).mockResolvedValue({ address: 'GEMAIL' } as never);
    await mountRestored();
    expect(ctx.wallet).toEqual({ kind: 'freighter', address: 'GFREIGHTER' });
    expect(api.getEmailSession).not.toHaveBeenCalled();
  });

  it('falls back to the email session when Freighter is not authorized', async () => {
    vi.mocked(api.getEmailSession).mockResolvedValue({ address: 'GEMAIL' } as never);
    await mountRestored();
    expect(ctx.wallet).toEqual({ kind: 'email', address: 'GEMAIL' });
  });

  it('stays signed out when neither exists', async () => {
    await mountRestored();
    expect(ctx.wallet).toBeNull();
    expect(ctx.freighterAvailable).toBe(true);
  });

  it('restores the email session when getConnectedAddress rejects, without unhandled rejections', async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      vi.mocked(getConnectedAddress).mockRejectedValue(new Error('extension messaging error'));
      vi.mocked(api.getEmailSession).mockResolvedValue({ address: 'GEMAIL' } as never);
      await mount();
      await flush();
      expect(ctx.wallet).toEqual({ kind: 'email', address: 'GEMAIL' });
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });

  it('sets freighterAvailable to false when isFreighterAvailable rejects, without unhandled rejections', async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      vi.mocked(isFreighterAvailable).mockRejectedValue(new Error('extension disabled'));
      await mount();
      await flush();
      expect(ctx.freighterAvailable).toBe(false);
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });
});

describe('WalletProvider actions', () => {
  it('connectWallet error sets `error` and returns null', async () => {
    vi.mocked(connectFreighter).mockRejectedValue(new Error('Wrong network'));
    await mountRestored();
    let result: unknown;
    await act(async () => {
      result = await ctx.connectWallet();
    });
    expect(result).toBeNull();
    expect(ctx.error).toBe('Wrong network');
    expect(ctx.connecting).toBe(false);
    expect(ctx.wallet).toBeNull();
  });

  it('connectWallet returns null and leaves `error` null when the user declines', async () => {
    vi.mocked(connectFreighter).mockRejectedValue(new UserCancelledError('Cancelled.'));
    await mount();
    await flush();
    let result: unknown;
    await act(async () => {
      result = await ctx.connectWallet();
    });
    expect(result).toBeNull();
    expect(ctx.error).toBeNull();
    expect(ctx.connecting).toBe(false);
    expect(ctx.wallet).toBeNull();
  });

  it('connectWallet still sets `error` when Freighter is not installed', async () => {
    vi.mocked(connectFreighter).mockRejectedValue(new Error('Freighter is not installed'));
    await mount();
    await flush();
    let result: unknown;
    await act(async () => {
      result = await ctx.connectWallet();
    });
    expect(result).toBeNull();
    expect(ctx.error).toBe('Freighter is not installed');
    expect(ctx.connecting).toBe(false);
  });

  it('verifyEmailCode success sets the email wallet and resets the step', async () => {
    vi.mocked(api.requestEmailCode).mockResolvedValue(undefined as never);
    vi.mocked(api.verifyEmailCode).mockResolvedValue({ address: 'GEMAIL' } as never);
    await mountRestored();
    await act(async () => {
      await ctx.requestEmailCode('a@b.co');
    });
    expect(ctx.emailStep).toBe('code-sent');
    await act(async () => {
      await ctx.verifyEmailCode('a@b.co', '123456');
    });
    expect(api.verifyEmailCode).toHaveBeenCalledWith('a@b.co', '123456');
    expect(ctx.wallet).toEqual({ kind: 'email', address: 'GEMAIL' });
    expect(ctx.emailStep).toBe('idle');
    expect(ctx.error).toBeNull();
  });

  it('freighter logout clears the wallet locally, sets the signed-out flag and does not restore on remount', async () => {
    vi.mocked(getConnectedAddress).mockResolvedValue('GFREIGHTER' as never);
    await mount();
    await flush();
    expect(ctx.wallet).toEqual({ kind: 'freighter', address: 'GFREIGHTER' });
    await act(async () => ctx.logout());
    expect(api.emailLogout).not.toHaveBeenCalled();
    expect(window.localStorage.getItem('polaris.signedOut')).toBe('1');
    expect(ctx.wallet).toBeNull();
    cleanup();
    await mount();
    await flush();
    expect(ctx.wallet).toBeNull();
  });

  it('email logout calls the backend, and a rejection keeps the user signed in with a retryable error', async () => {
    vi.mocked(api.getEmailSession).mockResolvedValue({ address: 'GEMAIL' } as never);
    vi.mocked(api.emailLogout).mockRejectedValueOnce(new Error('network down'));
    await mount();
    await flush();
    expect(ctx.wallet).toEqual({ kind: 'email', address: 'GEMAIL' });
    await act(async () => ctx.logout());
    expect(api.emailLogout).toHaveBeenCalledTimes(1);
    expect(ctx.wallet).toEqual({ kind: 'email', address: 'GEMAIL' });
    expect(ctx.error).toBe("Couldn't sign out — try again");
    expect(window.localStorage.getItem('polaris.signedOut')).toBeNull();
    await act(async () => ctx.logout());
    expect(api.emailLogout).toHaveBeenCalledTimes(2);
    expect(ctx.wallet).toBeNull();
    expect(ctx.error).toBeNull();
  });

  it('stays signed out after an email logout and reload even when Freighter is authorized', async () => {
    vi.mocked(api.verifyEmailCode).mockResolvedValue({ address: 'GEMAIL' } as never);
    await mount();
    await flush();
    await act(async () => {
      await ctx.verifyEmailCode('a@b.co', '123456');
    });
    expect(ctx.wallet).toEqual({ kind: 'email', address: 'GEMAIL' });

    await act(async () => ctx.logout());
    expect(api.emailLogout).toHaveBeenCalled();
    expect(ctx.wallet).toBeNull();

    cleanup();
    vi.mocked(getConnectedAddress).mockResolvedValue('GFREIGHTER' as never);
    vi.mocked(api.getEmailSession).mockResolvedValue({ address: 'GEMAIL' } as never);
    await mount();
    await flush();
    expect(ctx.wallet).toBeNull();
    expect(getConnectedAddress).not.toHaveBeenCalled();
    expect(api.getEmailSession).not.toHaveBeenCalled();
  });
});

describe('Freighter sign-out (#112)', () => {
  it('persists across a remount: a reload does not silently restore the wallet', async () => {
    vi.mocked(getConnectedAddress).mockResolvedValue('GFREIGHTER' as never);
    await mountRestored();
    expect(ctx.wallet).toEqual({ kind: 'freighter', address: 'GFREIGHTER' });

    await act(async () => ctx.logout());
    expect(ctx.wallet).toBeNull();
    expect(api.emailLogout).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(SIGNED_OUT_KEY)).toBe('1');

    // Remount, as on a reload or a new tab. Freighter still reports the
    // origin as authorized, but the signed-out flag suppresses the restore.
    cleanup();
    vi.mocked(getConnectedAddress).mockClear();
    await mountRestored();
    expect(ctx.wallet).toBeNull();
    expect(getConnectedAddress).not.toHaveBeenCalled();
    expect(api.getEmailSession).not.toHaveBeenCalled();
  });

  it('an explicit connect clears the signed-out flag and signs back in', async () => {
    window.localStorage.setItem(SIGNED_OUT_KEY, '1');
    vi.mocked(getConnectedAddress).mockResolvedValue('GFREIGHTER' as never);
    vi.mocked(connectFreighter).mockResolvedValue('GFREIGHTER' as never);
    await mountRestored();
    expect(ctx.wallet).toBeNull();

    await act(async () => {
      await ctx.connectWallet();
    });
    expect(ctx.wallet).toEqual({ kind: 'freighter', address: 'GFREIGHTER' });
    expect(window.localStorage.getItem(SIGNED_OUT_KEY)).toBeNull();
  });
});

describe('email sign-out (#113)', () => {
  beforeEach(() => {
    vi.mocked(api.getEmailSession).mockResolvedValue({ address: 'GEMAIL' } as never);
  });

  it('keeps the user signed in until api.emailLogout() resolves', async () => {
    const pending = deferred<void>();
    vi.mocked(api.emailLogout).mockReturnValue(pending.promise as never);
    await mountRestored();
    expect(ctx.wallet).toEqual({ kind: 'email', address: 'GEMAIL' });

    let logout!: Promise<void>;
    await act(async () => {
      logout = ctx.logout();
    });
    expect(ctx.wallet).toEqual({ kind: 'email', address: 'GEMAIL' });

    await act(async () => {
      pending.resolve();
      await logout;
    });
    expect(ctx.wallet).toBeNull();
    // Email sign-out ends the server session; it never sets the Freighter flag.
    expect(window.localStorage.getItem(SIGNED_OUT_KEY)).toBeNull();
  });

  it('keeps the user signed in with a retryable error when api.emailLogout() fails', async () => {
    vi.mocked(api.emailLogout).mockRejectedValueOnce(new Error('backend blip'));
    await mountRestored();

    await act(async () => ctx.logout());
    expect(api.emailLogout).toHaveBeenCalledTimes(1);
    expect(ctx.wallet).toEqual({ kind: 'email', address: 'GEMAIL' });
    expect(ctx.error).toBe("Couldn't sign out — try again");

    // Retrying succeeds and signs out.
    await act(async () => ctx.logout());
    expect(api.emailLogout).toHaveBeenCalledTimes(2);
    expect(ctx.wallet).toBeNull();
    expect(ctx.error).toBeNull();
  });
});

describe('WalletProvider sign-out persistence (#112)', () => {
  it('Freighter sign-out persists across remount and suppresses silent restore', async () => {
    vi.mocked(getConnectedAddress).mockResolvedValue('GFREIGHTER' as never);
    await mount();
    await flush();
    expect(ctx.wallet).toEqual({ kind: 'freighter', address: 'GFREIGHTER' });

    await act(async () => ctx.logout());
    expect(ctx.wallet).toBeNull();
    expect(window.localStorage.getItem('polaris.signedOut')).toBe('1');

    // Remount (simulates reload): Freighter still reports the address, but the flag wins.
    cleanup();
    await mount();
    await flush();
    expect(ctx.wallet).toBeNull();
    expect(getConnectedAddress).toHaveBeenCalledTimes(1);
  });

  it('explicit connect clears the signed-out flag and restores the wallet', async () => {
    window.localStorage.setItem('polaris.signedOut', '1');
    vi.mocked(connectFreighter).mockResolvedValue('GFREIGHTER' as never);
    await mount();
    await flush();
    expect(ctx.wallet).toBeNull();

    await act(async () => {
      await ctx.connectWallet();
    });
    expect(ctx.wallet).toEqual({ kind: 'freighter', address: 'GFREIGHTER' });
    expect(window.localStorage.getItem('polaris.signedOut')).toBeNull();
  });

  it('email logout only clears local state after api.emailLogout() resolves', async () => {
    vi.mocked(api.getEmailSession).mockResolvedValue({ address: 'GEMAIL' } as never);
    let resolveLogout: () => void = () => {};
    vi.mocked(api.emailLogout).mockImplementation(
      () => new Promise((resolve) => (resolveLogout = () => resolve(undefined as never))),
    );
    await mount();
    await flush();
    expect(ctx.wallet).toEqual({ kind: 'email', address: 'GEMAIL' });

    let pending: Promise<void> = Promise.resolve();
    await act(async () => {
      pending = ctx.logout();
    });
    // Backend call still pending: the wallet must stay signed in.
    expect(ctx.wallet).toEqual({ kind: 'email', address: 'GEMAIL' });

    await act(async () => {
      resolveLogout();
      await pending;
    });
    expect(ctx.wallet).toBeNull();
    expect(api.emailLogout).toHaveBeenCalledTimes(1);
  });

  it('failed email logout keeps the wallet signed in with a retryable error', async () => {
    vi.mocked(api.getEmailSession).mockResolvedValue({ address: 'GEMAIL' } as never);
    vi.mocked(api.emailLogout).mockRejectedValueOnce(new Error('backend blip'));
    await mount();
    await flush();

    await act(async () => ctx.logout());
    expect(ctx.wallet).toEqual({ kind: 'email', address: 'GEMAIL' });
    expect(ctx.error).toBe("Couldn't sign out — try again");

    // Retry succeeds and clears local state.
    await act(async () => ctx.logout());
    expect(ctx.wallet).toBeNull();
    expect(ctx.error).toBeNull();
    expect(api.emailLogout).toHaveBeenCalledTimes(2);
  });
});
