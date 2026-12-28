import { config } from './config';

/**
 * Passkey (WebAuthn) registration and signing, producing the exact byte
 * shapes `polaris-smart-wallet`'s `__check_auth` expects. See that
 * contract's doc comment (in `polaris-contracts`) for the verification
 * side of this; the two load-bearing, non-obvious pieces mirrored here are:
 *
 * 1. The browser's `AuthenticatorAssertionResponse.signature` is
 *    DER-encoded ECDSA — the contract wants raw, fixed-width 32-byte r ‖
 *    32-byte s (64 bytes total).
 * 2. Soroban's `secp256r1_verify` rejects high-S signatures. DER decoding
 *    alone doesn't fix this — `s` must be explicitly replaced with `n - s`
 *    whenever `s > n/2`. This was confirmed empirically (not assumed) by
 *    the contract's own test suite; skipping it makes every real signature
 *    fail host verification roughly half the time for no visible reason.
 */

// NIST P-256 (secp256r1) curve order.
const P256_N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;

export interface PasskeyIdentity {
  /** base64url, as returned by the authenticator — save this to target the same passkey on later sign-ins. */
  credentialId: string;
  /** 65-byte uncompressed secp256r1 SEC1 point (0x04 ‖ X ‖ Y), hex-encoded. */
  publicKeyHex: string;
}

export interface WebAuthnAssertion {
  authenticatorDataHex: string;
  clientDataJsonBase64: string;
  /** Raw 64-byte r ‖ s, low-S normalized. */
  signatureHex: string;
}

export type PasskeyAction = 'create' | 'sign-in' | 'trade';

/** `NotAllowedError` covers "the user dismissed the prompt", "no passkey here" and "it timed out" alike, so what to suggest depends on what they were doing. */
const NOT_ALLOWED_MESSAGES: Record<PasskeyAction, string> = {
  create:
    "The passkey prompt didn't finish. Make sure Face ID, Touch ID or Windows Hello is set up on this device, then try again.",
  'sign-in': "No passkey was used. Try again, or create an account if you don't have one yet.",
  trade: 'Not confirmed, so nothing was traded. Try again when you are ready.',
};

const WEBAUTHN_ERROR_MESSAGES: Record<string, string> = {
  AbortError: 'Cancelled.',
  TimeoutError:
    "Your browser's passkey prompt didn't respond. If you're in an embedded preview or an in-app browser, open this page in Safari or Chrome instead.",
  SecurityError: "This page isn't allowed to use passkeys right now. That's a configuration issue on our end, not yours.",
  NotSupportedError: "Your browser doesn't support the passkey method this app needs. Try updating it or switching browsers.",
  InvalidStateError: 'This device already has a Polaris passkey. Use "Sign in" instead of creating a new account.',
  ConstraintError: "This device's passkey method doesn't meet this app's security requirements.",
};

/**
 * `navigator.credentials.create/get` reject with a raw `DOMException` whose
 * `.message` is written for a spec, not a person (e.g. a literal link to
 * the WebAuthn spec's privacy-considerations section) — never show that
 * text directly. This maps the handful of names browsers actually throw to
 * something a user can act on; anything unrecognized falls back to a
 * generic retry message rather than leaking the raw exception.
 */
export function humanizeWebAuthnError(err: unknown, action: PasskeyAction = 'create'): string {
  const name = err instanceof Error || err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError') return NOT_ALLOWED_MESSAGES[action];
  return WEBAUTHN_ERROR_MESSAGES[name] ?? 'Something went wrong with your passkey. Please try again.';
}

/** Long enough to scan a QR code and approve on a phone; short enough that a webview whose prompt never appears doesn't hang forever. */
const PROMPT_TIMEOUT_MS = 60_000;

/**
 * Bounds the browser prompt only, never the network calls around it. The
 * caller's `signal` aborts with `AbortError`; our own deadline surfaces as
 * `TimeoutError` so the two read differently to the user.
 */
async function withPromptDeadline<T>(signal: AbortSignal | undefined, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const forward = () => controller.abort();
  if (signal?.aborted) controller.abort();
  signal?.addEventListener('abort', forward);
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, PROMPT_TIMEOUT_MS);
  try {
    return await run(controller.signal);
  } catch (err) {
    if (timedOut) throw new DOMException('passkey prompt timed out', 'TimeoutError');
    throw err;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', forward);
  }
}

/**
 * `signal` lets the caller abort a ceremony that never resolves — e.g. an
 * embedded webview (VS Code's Simple Browser, some in-app browsers) that
 * has no real platform-authenticator bridge, where `navigator.credentials
 * .create()` just hangs forever with no prompt and no rejection. The
 * `timeout` field below is only a hint to the *authenticator*; plenty of
 * environments ignore it, so the caller-side abort is what actually
 * guarantees this resolves.
 */
export async function registerPasskey(
  displayName: string,
  signal?: AbortSignal,
  /** Passkeys this device already has wallets for: the authenticator refuses to make another beside them (`InvalidStateError`), but still allows it if the old one is gone. */
  existingCredentialIds: string[] = [],
): Promise<PasskeyIdentity> {
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const userId = crypto.getRandomValues(new Uint8Array(16));

  const credential = (await withPromptDeadline(signal, (promptSignal) => navigator.credentials.create({
    signal: promptSignal,
    publicKey: {
      rp: { id: config.webauthnRpId, name: config.webauthnRpName },
      user: { id: userId, name: displayName, displayName },
      challenge,
      // ES256 only — the contract only implements secp256r1 verification.
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
      authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
      excludeCredentials: existingCredentialIds.map((id) => ({
        id: base64UrlToBytes(id) as BufferSource,
        type: 'public-key' as const,
      })),
      attestation: 'none',
      timeout: PROMPT_TIMEOUT_MS,
    },
  }))) as PublicKeyCredential | null;

  if (!credential) {
    throw new Error('passkey registration was cancelled');
  }

  const response = credential.response as AuthenticatorAttestationResponse;
  const spki = response.getPublicKey?.();
  if (!spki) {
    throw new Error('this browser/authenticator did not return a public key (getPublicKey unsupported)');
  }

  return {
    credentialId: bytesToBase64Url(new Uint8Array(credential.rawId)),
    publicKeyHex: bytesToHex(spkiToRawEcPoint(new Uint8Array(spki))),
  };
}

/** Prompts for a passkey over `challenge`. Omit `credentialId` to let the platform's picker offer every passkey saved for this site. */
async function promptAssertion(challenge: Uint8Array, credentialId?: string, signal?: AbortSignal) {
  const credential = (await withPromptDeadline(signal, (promptSignal) =>
    navigator.credentials.get({
      signal: promptSignal,
      publicKey: {
        challenge: challenge as BufferSource,
        rpId: config.webauthnRpId,
        allowCredentials: credentialId
          ? [{ id: base64UrlToBytes(credentialId) as BufferSource, type: 'public-key' }]
          : undefined,
        userVerification: 'preferred',
        timeout: PROMPT_TIMEOUT_MS,
      },
    }),
  )) as PublicKeyCredential | null;

  if (!credential) {
    throw new DOMException('no passkey was returned', 'NotAllowedError');
  }
  const response = credential.response as AuthenticatorAssertionResponse;
  return {
    credentialId: bytesToBase64Url(new Uint8Array(credential.rawId)),
    authenticatorData: new Uint8Array(response.authenticatorData),
    clientDataJson: new Uint8Array(response.clientDataJSON),
    signature: derToRawLowS(new Uint8Array(response.signature)),
  };
}

/**
 * Prompts the wallet's own passkey to sign `challenge` (32 bytes — the
 * `signaturePayloadHex` returned by `POST /wallets/tx/prepare`).
 */
export async function signWithPasskey(
  challenge: Uint8Array,
  credentialId: string,
  signal?: AbortSignal,
): Promise<WebAuthnAssertion> {
  const assertion = await promptAssertion(challenge, credentialId, signal);
  return {
    authenticatorDataHex: bytesToHex(assertion.authenticatorData),
    clientDataJsonBase64: bytesToBase64(assertion.clientDataJson),
    signatureHex: bytesToHex(assertion.signature),
  };
}

export interface SignInAssertion {
  credentialId: string;
  /** Raw 64-byte r ‖ s. */
  signature: Uint8Array;
  authenticatorData: Uint8Array;
  clientDataJson: Uint8Array;
  /** What we asked the passkey to sign, kept so the answer can be checked against it. */
  challenge: Uint8Array;
}

/** Asks for any passkey saved for this site, or for `credentialId` only. Proves nothing by itself: see `verifySignInAssertion`. */
export async function requestSignInAssertion(signal?: AbortSignal, credentialId?: string): Promise<SignInAssertion> {
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  return { ...(await promptAssertion(challenge, credentialId, signal)), challenge };
}

/**
 * Whether `assertion` was made just now, for this site, by the passkey that
 * owns `publicKeyHex`.
 *
 * This is what makes a wallet address looked up on the server safe to use:
 * a wrong or tampered `{ address, publicKeyHex }` record would otherwise
 * sign someone into a wallet their passkey can't control, and any XLM they
 * sent there would be gone.
 */
export async function verifySignInAssertion(
  assertion: SignInAssertion,
  publicKeyHex: string,
  origin: string = window.location.origin,
): Promise<boolean> {
  let clientData: { type?: unknown; challenge?: unknown; origin?: unknown };
  try {
    clientData = JSON.parse(new TextDecoder().decode(assertion.clientDataJson)) as typeof clientData;
  } catch {
    return false;
  }
  if (clientData.type !== 'webauthn.get') return false;
  if (clientData.challenge !== bytesToBase64Url(assertion.challenge)) return false;
  if (clientData.origin !== origin) return false;

  // authenticatorData: 32-byte SHA-256 of the rpId, then a flags byte whose
  // lowest bit means "a person was present".
  const rpIdHash = await sha256(new TextEncoder().encode(config.webauthnRpId));
  if (assertion.authenticatorData.length < 37) return false;
  if (bytesToHex(assertion.authenticatorData.slice(0, 32)) !== bytesToHex(rpIdHash)) return false;
  if ((assertion.authenticatorData[32] & 0x01) === 0) return false;

  if (!/^04[0-9a-f]{128}$/i.test(publicKeyHex)) return false;
  const clientDataHash = await sha256(assertion.clientDataJson);
  const signed = new Uint8Array(assertion.authenticatorData.length + clientDataHash.length);
  signed.set(assertion.authenticatorData);
  signed.set(clientDataHash, assertion.authenticatorData.length);
  try {
    const key = await crypto.subtle.importKey(
      'raw',
      hexToBytes(publicKeyHex) as BufferSource,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    );
    return await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      key,
      assertion.signature as BufferSource,
      signed as BufferSource,
    );
  } catch {
    return false; // not a point on the curve
  }
}

async function sha256(bytes: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource));
}

/**
 * A P-256 SubjectPublicKeyInfo DER blob has a fixed structure — 26 bytes of
 * fixed algorithm-identifier prefix, then a BIT STRING whose content is the
 * raw uncompressed point — so the trailing 65 bytes are always the point,
 * with no need for a general ASN.1 parser. `getPublicKey()` is only called
 * with `alg: -7` (ES256/P-256) requested, so this shape is guaranteed.
 */
function spkiToRawEcPoint(spki: Uint8Array): Uint8Array {
  const point = spki.slice(spki.length - 65);
  if (point[0] !== 0x04) {
    throw new Error('unexpected public key encoding (expected an uncompressed EC point)');
  }
  return point;
}

/** DER `30 len 02 rlen r 02 slen s` → raw 32-byte r ‖ 32-byte s, s normalized to low-S. Exported for direct testing — see `webauthn.spec.ts`. */
export function derToRawLowS(der: Uint8Array): Uint8Array {
  let offset = 0;
  if (der[offset++] !== 0x30) throw new Error('malformed signature: expected DER SEQUENCE');
  offset++; // total length (always short-form for a P-256 ECDSA signature)
  if (der[offset++] !== 0x02) throw new Error('malformed signature: expected INTEGER (r)');
  const rLen = der[offset++];
  const r = der.slice(offset, offset + rLen);
  offset += rLen;
  if (der[offset++] !== 0x02) throw new Error('malformed signature: expected INTEGER (s)');
  const sLen = der[offset++];
  const s = der.slice(offset, offset + sLen);
  offset += sLen;

  const rBig = bytesToBigInt(r);
  let sBig = bytesToBigInt(s);
  if (sBig > P256_N / 2n) {
    sBig = P256_N - sBig;
  }

  const out = new Uint8Array(64);
  out.set(bigIntTo32Bytes(rBig), 0);
  out.set(bigIntTo32Bytes(sBig), 32);
  return out;
}

function bytesToBigInt(bytes: Uint8Array): bigint {
  let result = 0n;
  for (const b of bytes) {
    result = (result << 8n) | BigInt(b);
  }
  return result;
}

function bigIntTo32Bytes(value: bigint): Uint8Array {
  const out = new Uint8Array(32);
  for (let i = 31; i >= 0; i--) {
    out[i] = Number(value & 0xffn);
    value >>= 8n;
  }
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(b64url.length / 4) * 4, '=');
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}
