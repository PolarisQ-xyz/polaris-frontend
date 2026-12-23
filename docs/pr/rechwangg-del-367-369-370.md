## Changes

- #367 filters out watching markets at or past expiry while preserving soonest-first ordering. Tests cover one millisecond before expiry, the boundary and one millisecond after.
- #369 adds server-generated titles and Open Graph metadata to both detail routes. The classic market shows the strike and UTC expiry. Perpetuals use the contract suffix. Failed requests fall back to Polaris.
- #370 shares the sheet wrapper and resize observer. The CSS variable now belongs to the containing grid and is cleaned up on unmount.

## Verification

14 focused Vitest tests passed. At 375 × 812 in Chrome, the original and shared sheets produced identical screenshots using isolated sample content. The sheet measured 211px with 227px of bottom padding, leaving 16px of clearance.

| Before | After |
| --- | --- |
| ![Original sheet](370-before.png) | ![Shared sheet](370-after.png) |

The upstream market page returned HTTP 500 before checkout. The auth controls contain invalid JSX and the trade card declares rolloverState twice. No end-to-end wallet buy or rejection was verified. #364 remains open.

Closes #367
Closes #369
Closes #370
