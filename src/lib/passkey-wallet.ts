import { api, errorStatus, isMissingEndpoint } from './api';
import {
  findKnownWallet,
  loadKnownWallets,
  loadPendingPasskey,
  saveActiveWallet,
  savePendingPasskey,
  type PasskeyWallet,
  type StoredWallet,
} from './wallet-storage';
import {
  hexToBytes,
  registerPasskey,
  requestSignInAssertion,
  signWithPasskey,
  verifySignInAssertion,
  type PasskeyIdentity,
  type SignInAssertion,
} from './webauthn';

export type { StoredWallet } from './wallet-storage';

export type WalletStep = 'passkey' | 'deploying' | 'finding';

/** Expected ways signing in can fail. The message is written for the user. */
export class WalletSignInError extends Error {
  constructor(
    message: string,
    /** Creating an account is a sensible next step. */
    readonly offerCreate: boolean,
  ) {
    super(message);
    this.name = 'WalletSignInError';
  }
}

/** The passkey exists but its wallet doesn't yet. Retrying finishes the same one. */
export class WalletSetupUnfinishedError extends Error {
  constructor(readonly cause: unknown) {
    super('Your passkey is saved, but we could not finish setting up your account.');
    this.name = 'WalletSetupUnfinishedError';
  }
}

/**
 * First-time onboarding: register a passkey, then have the backend deploy
 * (and pay for) a smart-wallet contract for its public key. No XLM, no
 * browser extension — just a Face ID/Touch ID prompt.
 *
 * `onStep` reports which of the two real waits is in flight, so the UI can
 * narrate what's happening instead of showing one opaque spinner across
 * both a biometric prompt and an on-chain deployment. `signal` only aborts
 * the prompt: once the deploy is sent there is nothing to take back.
 */
export async function createPasskeyWallet(onStep: (step: WalletStep) => void, signal?: AbortSignal): Promise<PasskeyWallet> {
  let identity: PasskeyIdentity | null = loadPendingPasskey();
  onStep('passkey');
  if (identity) {
    // It may be from someone else who used this browser. Finishing it without
    // asking would sign this person into a wallet the other one controls.
    await confirmPasskey(identity, await requestSignInAssertion(signal, identity.credentialId));
  } else {
    // Shown in the OS passkey picker, where several identical names would be impossible to tell apart.
    const name = `Polaris (${new Date().toLocaleDateString(undefined, { dateStyle: 'medium' })})`;
    identity = await registerPasskey(
      name,
      signal,
      loadKnownWallets().map((w) => w.credentialId),
    );
    savePendingPasskey(identity);
  }
  return deployFor(identity, onStep);
}

async function confirmPasskey(identity: PasskeyIdentity, assertion: SignInAssertion): Promise<void> {
  if (!(await verifySignInAssertion(assertion, identity.publicKeyHex))) {
    throw new WalletSignInError("We couldn't confirm that passkey, so we didn't finish setting up the account.", false);
  }
}

/** Forgets a passkey whose wallet was never confirmed, so a new account can be made. Nothing was put in that wallet; if it does exist, "Sign in" still finds it. */
export function discardPendingPasskey(): void {
  savePendingPasskey(null);
}

async function deployFor(identity: PasskeyIdentity, onStep: (step: WalletStep) => void): Promise<PasskeyWallet> {
  onStep('deploying');
  let address: string;
  try {
    ({ address } = await api.deployWallet(identity.publicKeyHex, identity.credentialId));
  } catch (err) {
    // 409: this passkey is already tied to a different key. It can never succeed, so stop offering to finish it.
    if (errorStatus(err) === 409) {
      savePendingPasskey(null);
      throw new WalletSignInError("That passkey can't be used for a new account. Try signing in, or create another account.", true);
    }
    throw new WalletSetupUnfinishedError(err);
  }
  const wallet: PasskeyWallet = { kind: 'passkey', credentialId: identity.credentialId, address };
  // Saved before funding: from here on the wallet is real and must not be lost.
  saveActiveWallet(wallet);
  savePendingPasskey(null);
  // Best-effort: a fresh wallet holds 0 XLM and `buy` pulls its collateral
  // straight from it. Never block onboarding on Friendbot being slow or
  // down — the trade form offers this again when the balance is short.
  await api.faucet(address).catch(() => {});
  return wallet;
}

/**
 * Signs in with a passkey made earlier, here or on another device. Never
 * creates a wallet, except to finish one whose setup was interrupted.
 */
export async function signInWithPasskey(onStep: (step: WalletStep) => void, signal?: AbortSignal): Promise<PasskeyWallet> {
  onStep('passkey');
  const assertion = await requestSignInAssertion(signal);
  const { credentialId } = assertion;

  const known = findKnownWallet(credentialId);
  if (known) {
    saveActiveWallet(known);
    return known;
  }

  const pending = loadPendingPasskey();
  if (pending?.credentialId === credentialId) {
    await confirmPasskey(pending, assertion);
    return deployFor(pending, onStep);
  }

  onStep('finding');
  let found: { address: string; publicKeyHex: string };
  try {
    found = await api.getWalletByCredential(credentialId);
  } catch (err) {
    if (isMissingEndpoint(err)) {
      throw new WalletSignInError(
        "We can't look up accounts from other browsers yet. If you've used Polaris in another browser, sign in there.",
        true,
      );
    }
    if (errorStatus(err) === 404) {
      throw new WalletSignInError(
        "We couldn't find an account for that passkey. If you've used Polaris in another browser, sign in there. Otherwise, create an account.",
        true,
      );
    }
    throw err;
  }
  if (!(await verifySignInAssertion(assertion, found.publicKeyHex))) {
    throw new WalletSignInError("We couldn't confirm that passkey belongs to this account, so we didn't sign you in.", false);
  }
  const wallet: PasskeyWallet = { kind: 'passkey', credentialId, address: found.address };
  saveActiveWallet(wallet);
  return wallet;
}

export type TradePhase = 'preparing' | 'signing' | 'submitting';

/**
 * Runs a market contract call authorized by the stored wallet.
 *
 * - `'passkey'`: prepare (simulate + get the exact bytes to sign) → passkey
 *   signs in the browser (a real Face ID/Touch ID prompt) → submit (backend
 *   attaches the signature, pays the fee, and submits). See
 *   `polaris-oracle`'s `AuthRelayService` for the server half.
 * - `'email'`: a single call to `/auth/email/trade` — the backend does the
 *   same prepare/sign/submit sequence itself, signing with the session's
 *   custodial key (see `EmailAuthService`) instead of prompting a browser
 *   ceremony that has nowhere to happen.
 */
export async function callAsWallet(
  wallet: StoredWallet,
  contractId: string,
  functionName: 'buy' | 'sell' | 'split' | 'merge' | 'transfer' | 'redeem',
  args: Record<string, string | number>,
  /** `polaris-perpetual` shares every one of these functions' name and shape with `polaris-market` (see `polaris-contracts/README.md`'s "The perpetual contract") — this just picks which compiled spec the backend encodes `args` against. */
  contractKind: 'market' | 'perpetual',
  onPhase?: (phase: TradePhase) => void,
): Promise<{ txHash: string }> {
  if (wallet.kind === 'email') {
    onPhase?.('submitting');
    return api.emailTrade({ contractId, function: functionName, args, contractKind });
  }

  onPhase?.('preparing');
  const prepared = await api.prepareAuth({
    walletAddress: wallet.address,
    contractId,
    function: functionName,
    args,
    contractKind,
  });

  onPhase?.('signing');
  const assertion = await signWithPasskey(hexToBytes(prepared.signaturePayloadHex), wallet.credentialId);

  onPhase?.('submitting');
  return api.submitAuth({
    entryXdr: prepared.entryXdr,
    validUntilLedgerSeq: prepared.validUntilLedgerSeq,
    contractId,
    function: functionName,
    args,
    assertion,
    contractKind,
  });
}
