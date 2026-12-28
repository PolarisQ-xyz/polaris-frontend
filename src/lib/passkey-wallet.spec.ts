// @vitest-environment jsdom
import { createHash, generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from './api';
import { createPasskeyWallet, discardPendingPasskey, signInWithPasskey, WalletSetupUnfinishedError, WalletSignInError } from './passkey-wallet';
import {
  clearActiveWallet,
  findKnownWallet,
  loadActiveWallet,
  loadKnownWallets,
  loadPendingPasskey,
  saveActiveWallet,
} from './wallet-storage';
import { bytesToBase64Url, bytesToHex } from './webauthn';

/** An authenticator that signs for real, so verification is tested against genuine signatures. */
class FakePasskey {
  readonly id: Uint8Array;
  readonly publicKeyHex: string;
  private readonly privateKey: KeyObject;
  private readonly spki: Buffer;
  origin = window.location.origin;
  rpId = 'localhost';
  type = 'webauthn.get';
  staleChallenge: string | null = null;

  constructor(seed: number) {
    const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    this.privateKey = privateKey;
    this.spki = publicKey.export({ type: 'spki', format: 'der' });
    this.publicKeyHex = this.spki.subarray(-65).toString('hex');
    this.id = new Uint8Array(16).fill(seed);
  }

  get credentialId() {
    return bytesToBase64Url(this.id);
  }

  create = () => ({ rawId: this.id.buffer, response: { getPublicKey: () => new Uint8Array(this.spki).buffer } });

  get = (options: CredentialRequestOptions) => {
    const challenge = bytesToBase64Url(options.publicKey!.challenge as Uint8Array);
    const clientDataJSON = Buffer.from(
      JSON.stringify({ type: this.type, challenge: this.staleChallenge ?? challenge, origin: this.origin }),
    );
    const authenticatorData = Buffer.concat([
      createHash('sha256').update(this.rpId).digest(),
      Buffer.from([0x05, 0, 0, 0, 0]),
    ]);
    const signature = sign(
      'sha256',
      Buffer.concat([authenticatorData, createHash('sha256').update(clientDataJSON).digest()]),
      this.privateKey,
    );
    return { rawId: this.id.buffer, response: { authenticatorData, clientDataJSON, signature } };
  };
}

const credentials = { create: vi.fn(), get: vi.fn() };
const noStep = () => {};
const http = (status: number, serverMessage: string) => new ApiError('http', 'x', { status, serverMessage });

beforeEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  credentials.create.mockReset();
  credentials.get.mockReset();
  Object.defineProperty(navigator, 'credentials', { value: credentials, configurable: true });
  vi.spyOn(api, 'faucet').mockResolvedValue({ funded: true, alreadyExists: false });
});

function plugIn(passkey: FakePasskey) {
  credentials.create.mockImplementation(async () => passkey.create());
  credentials.get.mockImplementation(async (o: CredentialRequestOptions) => passkey.get(o));
}

describe('signing in', () => {
  it('never registers a passkey', async () => {
    const passkey = new FakePasskey(1);
    plugIn(passkey);
    saveActiveWallet({ kind: 'passkey', credentialId: passkey.credentialId, address: 'CKNOWN' });
    await signInWithPasskey(noStep);
    expect(credentials.create).not.toHaveBeenCalled();
    // Discoverable: every passkey for this site is offered, not one in particular.
    expect(credentials.get.mock.calls[0][0].publicKey.allowCredentials).toBeUndefined();
  });

  it('returns to the same wallet after signing out, without asking the backend', async () => {
    const passkey = new FakePasskey(1);
    plugIn(passkey);
    const lookup = vi.spyOn(api, 'getWalletByCredential');
    saveActiveWallet({ kind: 'passkey', credentialId: passkey.credentialId, address: 'CKNOWN' });
    clearActiveWallet();
    expect(loadActiveWallet()).toBeNull();

    expect((await signInWithPasskey(noStep)).address).toBe('CKNOWN');
    expect(loadActiveWallet()?.address).toBe('CKNOWN');
    expect(lookup).not.toHaveBeenCalled();
  });

  it('finds the wallet through the backend on a new device', async () => {
    const passkey = new FakePasskey(2);
    plugIn(passkey);
    const lookup = vi
      .spyOn(api, 'getWalletByCredential')
      .mockResolvedValue({ address: 'CREMOTE', publicKeyHex: passkey.publicKeyHex });
    expect((await signInWithPasskey(noStep)).address).toBe('CREMOTE');
    expect(lookup).toHaveBeenCalledWith(passkey.credentialId);
    expect(findKnownWallet(passkey.credentialId)?.address).toBe('CREMOTE');
  });

  it.each<[string, (p: FakePasskey) => string | void]>([
    ['the record is for another key', () => new FakePasskey(9).publicKeyHex],
    ['the key is not a key', () => '04' + '00'.repeat(64)],
    ['the challenge is an old one', (p) => void (p.staleChallenge = 'b2xk')],
    ['the origin is another site', (p) => void (p.origin = 'https://evil.example')],
    ['the rpId is another site', (p) => void (p.rpId = 'evil.example')],
    ['it is a registration, not a sign-in', (p) => void (p.type = 'webauthn.create')],
  ])('refuses the backend address when %s', async (_name, tamper) => {
    const passkey = new FakePasskey(3);
    const otherKey = tamper(passkey);
    plugIn(passkey);
    vi.spyOn(api, 'getWalletByCredential').mockResolvedValue({
      address: 'CWRONG',
      publicKeyHex: otherKey || passkey.publicKeyHex,
    });
    await expect(signInWithPasskey(noStep)).rejects.toBeInstanceOf(WalletSignInError);
    expect(loadActiveWallet()).toBeNull();
    expect(loadKnownWallets()).toEqual([]);
  });

  it('says so when no wallet matches, and offers to create one', async () => {
    plugIn(new FakePasskey(4));
    vi.spyOn(api, 'getWalletByCredential').mockRejectedValue(http(404, 'no wallet for that credential'));
    await expect(signInWithPasskey(noStep)).rejects.toMatchObject({
      offerCreate: true,
      message: expect.stringMatching(/couldn't find an account/),
    });
  });

  it('does not claim there is no account when the backend cannot look', async () => {
    plugIn(new FakePasskey(4));
    vi.spyOn(api, 'getWalletByCredential').mockRejectedValue(http(404, 'Cannot GET /wallets/by-credential'));
    await expect(signInWithPasskey(noStep)).rejects.toMatchObject({ message: expect.stringMatching(/can't look up/) });
  });
});

describe('creating an account', () => {
  it('registers the credential id with the backend so other devices can find it', async () => {
    const passkey = new FakePasskey(5);
    plugIn(passkey);
    const deploy = vi.spyOn(api, 'deployWallet').mockResolvedValue({ address: 'CNEW' });
    await createPasskeyWallet(noStep);
    expect(deploy).toHaveBeenCalledWith(passkey.publicKeyHex, passkey.credentialId);
    expect(loadActiveWallet()?.address).toBe('CNEW');
    expect(loadPendingPasskey()).toBeNull();
  });

  it('retries a failed deploy with the same passkey', async () => {
    const passkey = new FakePasskey(5);
    plugIn(passkey);
    const deploy = vi
      .spyOn(api, 'deployWallet')
      .mockRejectedValueOnce(http(500, 'Internal server error'))
      .mockResolvedValueOnce({ address: 'CNEW' });
    await expect(createPasskeyWallet(noStep)).rejects.toBeInstanceOf(WalletSetupUnfinishedError);
    expect(loadPendingPasskey()?.credentialId).toBe(passkey.credentialId);

    expect((await createPasskeyWallet(noStep)).address).toBe('CNEW');
    expect(credentials.create).toHaveBeenCalledTimes(1);
    expect(deploy.mock.calls[1]).toEqual(deploy.mock.calls[0]);
  });

  it('also finishes it if they press "Sign in" with that passkey', async () => {
    plugIn(new FakePasskey(5));
    vi.spyOn(api, 'deployWallet').mockRejectedValueOnce(http(500, 'x')).mockResolvedValueOnce({ address: 'CNEW' });
    await expect(createPasskeyWallet(noStep)).rejects.toThrow();
    expect((await signInWithPasskey(noStep)).address).toBe('CNEW');
  });

  it("does not finish someone else's account without their passkey", async () => {
    const theirs = new FakePasskey(5);
    plugIn(theirs);
    const deploy = vi.spyOn(api, 'deployWallet').mockRejectedValueOnce(http(500, 'x')).mockResolvedValue({ address: 'CNEW' });
    await expect(createPasskeyWallet(noStep)).rejects.toThrow();

    credentials.get.mockRejectedValueOnce(new DOMException('no passkey here', 'NotAllowedError'));
    await expect(createPasskeyWallet(noStep)).rejects.toThrow('no passkey here');
    expect(credentials.get.mock.calls[0][0].publicKey.allowCredentials).toHaveLength(1);
    const other = new FakePasskey(5); // claims the same id, holds another key
    credentials.get.mockImplementationOnce(async (o: CredentialRequestOptions) => other.get(o));
    await expect(createPasskeyWallet(noStep)).rejects.toBeInstanceOf(WalletSignInError);
    expect(deploy).toHaveBeenCalledTimes(1);
    expect(loadActiveWallet()).toBeNull();

    discardPendingPasskey();
    const mine = new FakePasskey(6);
    plugIn(mine);
    expect((await createPasskeyWallet(noStep)).credentialId).toBe(mine.credentialId);
  });

  it('stops offering to finish a passkey the backend will never accept', async () => {
    plugIn(new FakePasskey(5));
    vi.spyOn(api, 'deployWallet').mockRejectedValue(http(409, 'conflict'));
    await expect(createPasskeyWallet(noStep)).rejects.toBeInstanceOf(WalletSignInError);
    expect(loadPendingPasskey()).toBeNull();
  });

  it('keeps the wallet when funding fails', async () => {
    plugIn(new FakePasskey(5));
    vi.spyOn(api, 'deployWallet').mockResolvedValue({ address: 'CNEW' });
    vi.spyOn(api, 'faucet').mockRejectedValue(http(429, 'rate limited'));
    expect((await createPasskeyWallet(noStep)).address).toBe('CNEW');
  });

  it('asks the authenticator not to make a second passkey beside a known one', async () => {
    saveActiveWallet({ kind: 'passkey', credentialId: 'AQEB', address: 'COLD' });
    plugIn(new FakePasskey(6));
    vi.spyOn(api, 'deployWallet').mockResolvedValue({ address: 'CNEW' });
    await createPasskeyWallet(noStep);
    const excluded = credentials.create.mock.calls[0][0].publicKey.excludeCredentials;
    expect(excluded.map((c: { id: Uint8Array }) => bytesToHex(c.id))).toEqual(['010101']);
  });
});

describe('the prompt deadline', () => {
  it('covers the prompt but not the deploy', async () => {
    vi.useFakeTimers();
    try {
      plugIn(new FakePasskey(7));
      vi.spyOn(api, 'deployWallet').mockImplementation(
        () => new Promise((resolve) => setTimeout(() => resolve({ address: 'CSLOW' }), 90_000)),
      );
      const slow = createPasskeyWallet(noStep);
      await vi.advanceTimersByTimeAsync(90_001);
      expect((await slow).address).toBe('CSLOW');

      window.localStorage.clear();
      credentials.create.mockImplementation(
        (o: CredentialCreationOptions) =>
          new Promise((_, reject) =>
            o.signal!.addEventListener('abort', () => reject(new DOMException('', 'AbortError'))),
          ),
      );
      const hung = createPasskeyWallet(noStep).catch((e: Error) => e.name);
      await vi.advanceTimersByTimeAsync(60_001);
      expect(await hung).toBe('TimeoutError');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('storage', () => {
  it.each([
    ['current', { kind: 'passkey', credentialId: 'cred', address: 'CADDR' }],
    ['before `kind` existed', { credentialId: 'cred', address: 'CADDR' }],
  ])('keeps someone signed in from the old format (%s), and remembers them after signing out', (_name, stored) => {
    window.localStorage.setItem('polaris.passkeyWallet', JSON.stringify(stored));
    expect(loadActiveWallet()).toEqual({ kind: 'passkey', credentialId: 'cred', address: 'CADDR' });
    clearActiveWallet();
    expect(loadActiveWallet()).toBeNull();
    expect(findKnownWallet('cred')?.address).toBe('CADDR');
  });

  it('remembers several wallets, latest first, without duplicates', () => {
    for (const n of ['a', 'b', 'a']) saveActiveWallet({ kind: 'passkey', credentialId: n, address: `C${n}` });
    expect(loadKnownWallets().map((w) => w.credentialId)).toEqual(['a', 'b']);
  });

  const JUNK = ['{not json', 'null', '3', '[]', '[null]', '{"kind":"passkey"}', '{"credentialId":1,"address":2}'];
  it.each(JUNK)('reads %s as signed out, and leaves it alone', (junk) => {
    for (const key of ['passkeyWallet', 'knownWallets', 'pendingPasskey']) window.localStorage.setItem(`polaris.${key}`, junk);
    expect(loadActiveWallet()).toBeNull();
    expect(loadKnownWallets()).toEqual([]);
    expect(loadPendingPasskey()).toBeNull();
    expect(window.localStorage.getItem('polaris.passkeyWallet')).toBe(junk);
    expect(window.localStorage.getItem('polaris.knownWallets')).toBe(junk);
  });

  it('keeps a copy of unreadable data when a new sign-in replaces it', () => {
    window.localStorage.setItem('polaris.passkeyWallet', '{"address":"CLOST');
    window.localStorage.setItem('polaris.knownWallets', '[{"address":"CLOST2"}]');
    saveActiveWallet({ kind: 'passkey', credentialId: 'new', address: 'CNEW' });
    expect(window.localStorage.getItem('polaris.passkeyWallet.unreadable')).toBe('{"address":"CLOST');
    expect(window.localStorage.getItem('polaris.knownWallets.unreadable')).toBe('[{"address":"CLOST2"}]');
    expect(loadKnownWallets().map((w) => w.address)).toEqual(['CNEW']);
  });

  it('keeps the readable entries of a partly broken list', () => {
    window.localStorage.setItem('polaris.knownWallets', '[null,{"credentialId":"ok","address":"COK"}]');
    expect(loadKnownWallets()).toEqual([{ kind: 'passkey', credentialId: 'ok', address: 'COK' }]);
  });
});
