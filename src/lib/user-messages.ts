import { ApiError } from './api';

const GENERIC = 'Something went wrong. Please try again.';
const OFFLINE = "Can't reach Polaris right now. Check your connection and try again.";
const UNCONFIRMED =
  'We lost track of this one, and it may still have gone through. Check your position and balance before trying again.';
const PRICE_MOVED = 'The price moved while you were confirming, so nothing was traded. Check the new quote and try again.';
const CLOSED = 'Trading has closed on this market.';
const TOO_LARGE = 'That is too large for this market right now. Try a smaller amount.';
const NOT_ENOUGH_SHARES = "You don't have that many shares to sell.";
const NOTHING_TO_COLLECT = 'There is nothing left to collect here.';
const LOW_BALANCE = "You don't have enough XLM for this.";

type Kind = 'market' | 'perpetual';

/**
 * The two contracts number their errors differently (`stellar contract info
 * interface --wasm` on the deployed `polaris_market.wasm` and
 * `polaris_perpetual.wasm`): code 9 is "market not open" on one and "price
 * moved" on the other.
 */
const CONTRACT_ERRORS: Record<Kind, Record<number, string>> = {
  market: {
    9: CLOSED,
    10: CLOSED,
    11: 'Enter an amount above 0.',
    12: NOT_ENOUGH_SHARES,
    13: PRICE_MOVED,
    21: "This market hasn't been settled yet. Check back shortly.",
    22: NOTHING_TO_COLLECT,
    23: TOO_LARGE,
  },
  perpetual: {
    6: CLOSED,
    7: 'Enter an amount above 0.',
    8: NOT_ENOUGH_SHARES,
    9: PRICE_MOVED,
    10: TOO_LARGE,
    11: 'This market is still open, so there is nothing to collect yet.',
    12: NOTHING_TO_COLLECT,
  },
};

/**
 * Turns any failure of an `api` call into something a person can act on.
 * Raw text never gets through: a backend sentence is shown only if it reads
 * like one (see `looksTechnical`).
 */
export function messageFromApiError(err: unknown, contractKind: Kind = 'market'): string {
  if (!(err instanceof ApiError)) return GENERIC;
  if (err.mayHaveLanded) return UNCONFIRMED;
  if (err.kind === 'timeout') return 'Polaris is taking too long to answer. Please try again.';
  if (err.kind === 'network') return OFFLINE;

  const server = err.serverMessage ?? '';
  // Before the code lookup: this is the XLM token contract's own error, and
  // its number (10) means something else in both of our contracts.
  if (/balance is not sufficient|resulting balance is not within/i.test(server)) return LOW_BALANCE;
  const code = /Error\(Contract, #(\d+)\)/.exec(server)?.[1];
  if (code) return CONTRACT_ERRORS[contractKind][Number(code)] ?? 'The network refused this. Nothing was traded.';

  if (err.status === 401) return 'Your session has ended. Sign in again to continue.';
  if (err.status === 429) return 'Too many tries in a short time. Wait a while, then try again.';
  if (err.status === 403) return GENERIC;
  if ((err.status ?? 0) >= 500 && !(err.status === 503 && server && !looksTechnical(server))) return 'Polaris is having trouble right now. Please try again in a minute.';
  return server && !looksTechnical(server) ? sentence(server) : GENERIC;
}

/** camelCase or SNAKE_CASE identifiers, contract ids and hashes, brackets, or simply far too long to be meant for a person. */
function looksTechnical(text: string): boolean {
  return (
    text.length > 160 ||
    /[{}<>[\]#|\\]|::/.test(text) ||
    /[a-z][A-Z]|[A-Za-z]_[A-Za-z]/.test(text) ||
    /[A-Za-z0-9]{30,}/.test(text) ||
    /\b(simulation|xdr|rpc|undefined|null|exception|econn\w*|property|cannot (get|post))\b/i.test(text)
  );
}

function sentence(text: string): string {
  const trimmed = text.trim();
  const capitalized = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  return /[.!?]$/.test(capitalized) ? capitalized : `${capitalized}.`;
}
