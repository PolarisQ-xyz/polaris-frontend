# Frontend architecture & data flow

This page explains where the frontend's data comes from, which data it trusts, and how often each query polls. Read it before you add a new query key or change a polling interval.

## Data flow

```mermaid
flowchart LR
  B[Browser / React Query] -- "reads (REST)" --> O[polaris-oracle]
  B -- "build + simulate + sign" --> F[Freighter extension]
  F -- "signed tx" --> B
  B -- "submit tx" --> R[Soroban RPC]
  B -- "email login + email trades (session cookie)" --> O
  O -- "custodial signing + submit" --> R
  O -- "indexes contract state" --> R
```

- **Reads**: all of them (markets, perpetuals, odds/prices, positions, fees, balances, admin stats) go through polaris-oracle's REST API in `src/lib/api.ts`. The base URL is `config.oracleUrl` in `src/lib/config.ts`.
- **Writes (Freighter)**: the browser builds, simulates, and sends its own transactions straight to Soroban RPC (`config.stellarRpcUrl`). Freighter signs them. See `src/lib/freighter-wallet.ts`. The oracle never sees the user's key.
- **Writes (email wallets)**: this is the fallback for browsers without a wallet extension. The browser calls `/auth/email/*` on the oracle with an httpOnly session cookie, and the oracle signs and submits with a custodial key.

## Trust boundaries

| Boundary                             | Trusted for                                           | Not trusted for                                                                                                   |
| ------------------------------------ | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| polaris-oracle REST                  | Displaying state (lists, prices, positions, balances) | Anything a Freighter user signs. Trade parameters come from the user and are simulated against RPC before signing |
| Soroban RPC                          | Simulation results and transaction submission         | — (public network parameters only, no secrets)                                                                    |
| Freighter                            | Holding keys and signing                              | — the frontend never sees a secret key                                                                            |
| Email session (oracle)               | Custodial signing for email users                     | Treat it as the oracle acting for the user. Only the oracle holds that key                                        |
| Admin key (`admin-key-provider.tsx`) | Gating `/admin` reads                                 | Client-side gate only. The oracle enforces it                                                                     |

All `NEXT_PUBLIC_*` values are public and get baked into the bundle. Never put a secret in one.

## Query keys & polling

Intervals are tiers. Reuse one of them instead of inventing a new number:

- **8s, `RESOLUTION_POLL_MS`** (`src/lib/format.ts`): a market waiting to resolve, and the lookup for its auto-rolled successor (`use-next-round.ts`). Market keys poll only while `isPollableStatus(status)` is true, so users see the outcome quickly.
- **15s**: prices, fees, perpetual state while it is `watching`, and the `ticker` key. These move with trading activity.
- **20s**: the connected wallet's XLM balance, and the per-market and per-perpetual portfolio rows (`use-portfolio-value.ts`).
- **30s**: lists and admin dashboards. These change slowly.
- **60s**: the display-currency USD rate (`display-currency-rate`). It is display-only: it converts amounts for the user and never feeds a signed transaction. A 15s poll would add load without changing what the user sees, so it gets its own tier.
- **none**: fetched once and refreshed only by invalidation after a write.

| Query key                            | Interval                        | Owner component(s)                                                                                                                                   | Invalidated by                                                                                  |
| ------------------------------------ | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `['markets']`                        | 30s                             | `app/(app)/page.tsx`, `app/(app)/markets/page.tsx`. Also read without polling in `bets/page.tsx`, `use-portfolio-value.ts`, `display-currency.tsx` (USD only), `admin/markets/page.tsx` | Admin market create/update (`admin/markets/page.tsx`)                                           |
| `['feed-markets', feedId]`           | 8s while the market is not open and no successor exists, else none | `use-next-round.ts` (via `trade-card.tsx`, `embed/[id]/page.tsx`)                                                       | —                                                                                               |
| `['market', id]`                     | 8s while pollable, else none    | `components/trade-card.tsx`, `app/(app)/market/[id]/page.tsx`, `app/embed/[id]/page.tsx`. Also read without polling in `markets/page.tsx`, `bets/page.tsx`. The rollover read in `market/[id]/page.tsx` uses `['market', rolloverFrom]` | `invalidateAfterTrade` (`query-keys.ts`) on trade success                                       |
| `['state', id]`                      | 8s while pollable, else none    | `trade-card.tsx`, `market/[id]/page.tsx`, `embed/[id]/page.tsx`. Also read without polling in `bets/page.tsx` and the rollover read in `trade-card.tsx`  | `invalidateAfterTrade` (also `use-buy-flow.ts`)                                                 |
| `['price', id]`                      | 15s                             | `app/(app)/page.tsx`, `markets/page.tsx`, `market/[id]/page.tsx`, `embed/[id]/page.tsx`. Also read without polling in `bets/page.tsx`                  | `invalidateAfterTrade` (also `use-buy-flow.ts`)                                                 |
| `['fee', id]`                        | 15s                             | `trade-card.tsx`, `market/[id]/page.tsx`, `embed/[id]/page.tsx`                                                                                      | —                                                                                               |
| `['position', id, address]`          | none                            | `trade-card.tsx`, `embed/[id]/page.tsx`, `bets/page.tsx`                                                                                             | `invalidateAfterTrade` (with `address`), rollover success (`trade-card.tsx`), `use-buy-flow.ts` |
| `['ticker', id]`                     | 15s                             | `app/(app)/page.tsx` (keyed by `contractId`), `app/(app)/market/[id]/page.tsx` (keyed by `feedId`). The same prefix carries two different identifiers. See note below | —                                                                                               |
| `['perpetuals']`                     | 30s                             | `app/(app)/perpetuals/page.tsx`. Also read without polling in `bets/page.tsx`, `use-portfolio-value.ts`, `admin/perpetuals/page.tsx`                 | Admin perpetual create/update (`admin/perpetuals/page.tsx`)                                     |
| `['perpetual', id]`                  | none                            | `perpetual-trade-card.tsx`, `perpetuals/page.tsx`, `perpetual/[id]/page.tsx`, `bets/page.tsx`                                                       | —                                                                                               |
| `['perpetualState', id]`             | 15s while `watching`, else none | `perpetual-trade-card.tsx`, `perpetual/[id]/page.tsx`. Also read without polling in `bets/page.tsx`                                                  | `invalidateAfterTrade`; admin price checkpoint (`admin/perpetuals/page.tsx`)                   |
| `['perpetualPrice', id]`             | 15s                             | `perpetuals/page.tsx`, `perpetual/[id]/page.tsx`. Also read without polling in `bets/page.tsx`                                                       | `invalidateAfterTrade`                                                                          |
| `['perpetualFee', id]`               | 15s                             | `perpetual-trade-card.tsx`, `perpetual/[id]/page.tsx`                                                                                                | —                                                                                               |
| `['perpetualPosition', id, address]` | none                            | `perpetual-trade-card.tsx`, `bets/page.tsx`                                                                                                          | `invalidateAfterTrade` (with `address`)                                                         |
| `['portfolio-row', id, address]`     | 20s                             | `use-portfolio-value.ts` (one per market)                                                                                                            | `invalidateAfterTrade` (market), `use-buy-flow.ts`                                              |
| `['portfolio-perpetual-row', id, address]` | 20s                       | `use-portfolio-value.ts` (one per perpetual)                                                                                                         | `invalidateAfterTrade` (perpetual)                                                              |
| `['walletBalance', address]`         | 20s                             | `components/auth-controls.tsx`. Also read without polling in `trade-card.tsx`, `perpetual-trade-card.tsx`                                            | `invalidateAfterTrade`, `use-buy-flow.ts`                                                       |
| `['display-currency-rate', feedId]`  | 60s                             | `lib/display-currency.tsx`                                                                                                                           | —                                                                                               |
| `['admin', 'overview', key]`         | 30s                             | `app/admin/page.tsx`                                                                                                                                 | —                                                                                               |
| `['admin', 'fee-revenue', key]`      | 30s                             | `app/admin/fee-revenue/page.tsx`                                                                                                                     | —                                                                                               |
| `['admin', 'treasury', key]`         | 30s                             | `app/admin/treasury/page.tsx`                                                                                                                        | —                                                                                               |
| `['admin', 'wallets', key]`          | 30s                             | `app/admin/wallets/page.tsx`                                                                                                                         | —                                                                                               |
| `['admin', 'network', key]`          | 30s                             | `app/admin/network/page.tsx`                                                                                                                         | —                                                                                               |
| `['admin', 'settlement-checks', key]`| 30s                             | `app/admin/settlement-checks/page.tsx`                                                                                                               | —                                                                                               |

Notes:

- The table lists every key in `qk` (`src/lib/query-keys.ts`). Literal keys that match a `qk` shape (`['markets']`, `['perpetuals']`, `['walletBalance', …]`, `['ticker', …]`, `['display-currency-rate', …]`, and the `bets/page.tsx` position key built from `kind`) are listed under the same row. They must stay identical in shape so invalidations reach them. Prefer `qk` for new code.
- `['ticker', id]` has two callers with different identifiers. The home page passes `featured.contractId`, and the market page passes `market.feedId`. The oracle endpoint is `/prices/{feedId}` (`getTickerPrice` in `api.ts`), so the home page's value needs checking. Until that is resolved, do not reuse this key with a different identifier.
- `invalidateAfterTrade` invalidates state, price, position, wallet balance and the portfolio row for the given kind. It is the single place that decides what a trade makes stale. Call it from every buy or redeem success path instead of listing keys by hand.
- React Query shares a cache entry when two components use the same key. If several components use one key, the shortest active `refetchInterval` wins. Keep keys identical, including element order, so that invalidations reach every reader.

## Adding a query

1. Reuse an existing key shape where one fits. New keys go in this table.
2. Pick an interval tier from the list above. A new tier needs a stated reason.
3. If a write changes the data, invalidate the key in that write's success path and record the trigger here.
