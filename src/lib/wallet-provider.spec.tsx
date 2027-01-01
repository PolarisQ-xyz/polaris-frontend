// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from './api';
import * as passkeyWallet from './passkey-wallet';
import { useTrade } from './use-trade';
import { WalletProvider, useWallet } from './wallet-provider';
import { isEmailSignOutPending, saveActiveWallet } from './wallet-storage';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let ctx: ReturnType<typeof useWallet>;
let trade: ReturnType<typeof useTrade>;
let root: Root;

/* eslint-disable react-hooks/globals -- how these tests reach the hooks */
function Probe() {
  ctx = useWallet();
  trade = useTrade('market');
  return null;
}
/* eslint-enable react-hooks/globals */

async function mount() {
  root = createRoot(document.createElement('div'));
  await act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <WalletProvider>
          <Probe />
        </WalletProvider>
      </QueryClientProvider>,
    ),
  );
}
async function reload() {
  await act(async () => root.unmount());
  await mount();
}

const unauthorized = new ApiError('http', 'x', { status: 401, serverMessage: 'not signed in' });

beforeEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});
afterEach(async () => act(async () => root.unmount()));

describe('signing out', () => {
  it('waits for the backend to drop the email session', async () => {
    vi.spyOn(api, 'getEmailSession').mockResolvedValue({ email: 'a@b.c', address: 'CEMAIL' });
    let finish = () => {};
    vi.spyOn(api, 'emailLogout').mockImplementation(() => new Promise((r) => (finish = () => r({ ok: true }))));
    await mount();
    expect(ctx.wallet?.address).toBe('CEMAIL');

    let done!: Promise<void>;
    await act(async () => void (done = ctx.logout()));
    expect(ctx.signingOut).toBe(true);
    await act(async () => {
      finish();
      await done;
    });
    expect(ctx.wallet).toBeNull();
    expect(isEmailSignOutPending()).toBe(false);
  });

  it('stays signed out after a reload even if the backend could not be reached', async () => {
    const session = vi.spyOn(api, 'getEmailSession').mockResolvedValue({ email: 'a@b.c', address: 'CEMAIL' });
    const logout = vi.spyOn(api, 'emailLogout').mockRejectedValue(new ApiError('network', 'x'));
    await mount();
    await act(async () => ctx.logout());
    expect(ctx.wallet).toBeNull();

    logout.mockResolvedValue({ ok: true });
    session.mockClear();
    await reload();
    expect(ctx.wallet).toBeNull();
    expect(session).not.toHaveBeenCalled(); // the leftover cookie is dropped, not used
    expect(isEmailSignOutPending()).toBe(false);
  });
});

describe('restoring', () => {
  it('keeps a passkey user signed in without asking the backend', async () => {
    const session = vi.spyOn(api, 'getEmailSession').mockRejectedValue(unauthorized);
    saveActiveWallet({ kind: 'passkey', credentialId: 'c', address: 'CPASS' });
    await mount();
    expect(ctx.wallet?.address).toBe('CPASS');
    expect(ctx.restoring).toBe(false);
    expect(session).not.toHaveBeenCalled();
  });

  it('does not crash on corrupt storage', async () => {
    vi.spyOn(api, 'getEmailSession').mockRejectedValue(unauthorized);
    window.localStorage.setItem('polaris.passkeyWallet', '{oops');
    await mount();
    expect(ctx.wallet).toBeNull();
    expect(ctx.restoring).toBe(false);
  });
});

describe('two taps at once', () => {
  beforeEach(() => void vi.spyOn(api, 'getEmailSession').mockRejectedValue(unauthorized));

  it('create one account', async () => {
    const create = vi
      .spyOn(passkeyWallet, 'createPasskeyWallet')
      .mockImplementation(async () => ({ kind: 'passkey', credentialId: 'c', address: 'CNEW' }));
    await mount();
    await act(async () => void (await Promise.all([ctx.createWallet(), ctx.createWallet(), ctx.signIn()])));
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('place one trade', async () => {
    const send = vi.spyOn(api, 'emailTrade').mockResolvedValue({ txHash: 'abc' });
    await mount();
    const call = { contractId: 'CM', fn: 'buy' as const, args: {} };
    const wallet = { kind: 'email' as const, address: 'CEMAIL' };
    await act(async () => void (await Promise.all([trade.run(wallet, call, 'ok'), trade.run(wallet, call, 'ok')])));
    expect(send).toHaveBeenCalledTimes(1);
    expect(trade.result).toMatchObject({ tone: 'success' });
    // and the lock is released
    await act(async () => void (await trade.run(wallet, call, 'ok')));
    expect(send).toHaveBeenCalledTimes(2);
  });
});

describe('a trade that fails', () => {
  beforeEach(() => void vi.spyOn(api, 'getEmailSession').mockResolvedValue({ email: 'a@b.c', address: 'CEMAIL' }));
  const wallet = { kind: 'email' as const, address: 'CEMAIL' };
  const buy = { contractId: 'CM', fn: 'buy' as const, args: {} };

  it('warns when it may have gone through', async () => {
    vi.spyOn(api, 'emailTrade').mockRejectedValue(new ApiError('timeout', 'x', { mayHaveLanded: true }));
    await mount();
    await act(async () => void (await trade.run(wallet, buy, 'ok')));
    expect(trade.result).toMatchObject({ tone: 'uncertain' });
  });

  it('signs out an expired email session', async () => {
    vi.spyOn(api, 'emailTrade').mockRejectedValue(unauthorized);
    await mount();
    expect(ctx.wallet).not.toBeNull();
    await act(async () => void (await trade.run(wallet, buy, 'ok')));
    expect(ctx.wallet).toBeNull();
  });

  it('says the winnings were collected if only the new bet failed', async () => {
    const send = vi
      .spyOn(api, 'emailTrade')
      .mockResolvedValueOnce({ txHash: 'r' })
      .mockRejectedValueOnce(new ApiError('http', 'x', { status: 400, serverMessage: 'Error(Contract, #13)' }));
    await mount();
    await act(async () => void (await trade.run(wallet, buy, 'ok', { contractId: 'COLD', fn: 'redeem', args: {} })));
    expect(send.mock.calls.map((c) => c[0].function)).toEqual(['redeem', 'buy']);
    expect(trade.result?.text).toMatch(/^Your winnings were collected.*price moved/i);
  });

  it('does not place the bet if collecting failed', async () => {
    const send = vi.spyOn(api, 'emailTrade').mockRejectedValue(new ApiError('network', 'x', { mayHaveLanded: true }));
    await mount();
    await act(async () => void (await trade.run(wallet, buy, 'ok', { contractId: 'COLD', fn: 'redeem', args: {} })));
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('reports a trade as landed before refreshing, and only if it was sent and may have worked', async () => {
    const landed = vi.fn();
    const go = (before?: typeof collect) => act(async () => void (await trade.run(wallet, buy, 'ok', before, landed)));
    const collect = { contractId: 'COLD', fn: 'redeem' as const, args: {} };
    const send = vi.spyOn(api, 'emailTrade');
    await mount();
    const maybe = new ApiError('timeout', 'x', { mayHaveLanded: true });

    send.mockResolvedValueOnce({ txHash: 'a' });
    landed.mockImplementationOnce(() => expect(window.localStorage.getItem('polaris.contracts.CEMAIL')).toBeNull());
    await go();
    expect(landed).toHaveBeenCalledTimes(1);

    send.mockRejectedValueOnce(maybe);
    await go();
    expect(landed).toHaveBeenCalledTimes(2);

    send.mockRejectedValueOnce(maybe); // collecting failed, so the trade was never sent
    await go(collect);
    send.mockRejectedValueOnce(new ApiError('http', 'x', { status: 400, serverMessage: 'no' }));
    await go();
    expect(landed).toHaveBeenCalledTimes(2);
  });
});
