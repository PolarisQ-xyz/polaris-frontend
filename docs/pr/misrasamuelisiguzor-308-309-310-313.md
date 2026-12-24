## Changes

- #308 offers email after a failed Freighter connection. Restored the wallet-provider form from the repository history because the active version contained invalid JSX. The embed test now renders the real form. Corrected the price fields that prevented the open widget from rendering.
- #309 sends one trade event with a lowercase side and hash on success. Freighter requires a successful final RPC response. Email trades use the existing emailTrade API and rely on its returned hash.
- #310 replaces undefined danger, fg and border variables with no, ink and line across the affected components.
- #313 uses the selected currency for the portfolio pill, bets, pools, positions, balances and payout previews. Stake entry, stake summaries, rollover prefills and fixed settlement terms stay in XLM. The settings copy explains this.

## Verification

25 focused Vitest cases passed, including mocked trade confirmations, the fallback form, and USD amounts for bets, payout previews and available balance. No references to the three undefined CSS variables remain. No live trade was made.

Full verification remains blocked. Upstream has duplicate rolloverState declarations in the classic card and unresolved theme variables in the header. TypeScript also reports parse errors in the admin perpetuals page and wallet-provider test. The broader test run includes failures for the closed-market reveal, negative amount formatting and countdowns. Leaving #313 open for full-page verification.

Closes #308
Closes #309
Closes #310
Refs #313
