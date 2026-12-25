## Changes

- #368 pairs each resize handler with its own iframe and checks sender and origin. The example supports repeated markets without duplicate IDs.
- #372 connects the existing XLM parser messages to classic, perpetual and embedded trade inputs with aria-describedby and aria-invalid.
- #373 exposes wallet errors as alerts. The provider already clears errors on reconnect. The Freighter rejection test now checks the accessibility tree.

## Verification

The embed and amount-input Vitest suites passed. An isolated Chrome accessibility snapshot of the rendered wallet error exposed the rejection as an alert. Chrome showed independent heights of 510px and 610px for two copies of the same example market.

Upstream main also fails the trade-card tests with duplicate rolloverState declarations, a missing Buy Yes button and a queryButton helper error. An existing JSX syntax error in auth-controls.tsx blocks the markets route, so the full Freighter test remains unverified.

Closes #368
Closes #372
Closes #373
