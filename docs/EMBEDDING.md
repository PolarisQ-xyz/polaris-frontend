# Embedding a Polaris market

Any market can run on a third-party site inside an `<iframe>` pointing at
`/embed/<contractId>`. The **Get embed code** button on a market's detail page
generates the snippet below with the correct origin and contract id filled in.

## Snippet

```html
<iframe
  id="polaris-<contractId>"
  src="https://<polaris-origin>/embed/<contractId>"
  width="360" height="420"
  style="border:0;border-radius:16px;overflow:hidden"
  title="Polaris market"
  sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms"
  referrerpolicy="strict-origin-when-cross-origin"
  loading="lazy"
></iframe>
<script>
  window.addEventListener('message', function (e) {
    if (e.origin !== 'https://<polaris-origin>' || !e.data || e.data.type !== 'polaris:resize') return;
    var f = document.getElementById('polaris-<contractId>');
    if (f && typeof e.data.height === 'number') f.style.height = e.data.height + 'px';
  });
</script>
```

The `<script>` block keeps the iframe's height in sync with the widget's
content (see [Sizing](#sizing)). Keep the `id` and the origin check in place
when you copy it.

## Host page CSP

Polaris serves `/embed/*` with `Content-Security-Policy: frame-ancestors *`,
so any site may frame it. Your own page's CSP must allow the Polaris origin as
a frame source. The following policy permits the iframe. To enable automatic resizing, also authorize the inline script with a CSP nonce or hash.

```
Content-Security-Policy: default-src 'self'; frame-src https://<polaris-origin>
```

Only the `frame-src` (or `child-src`) directive matters for the widget; the
widget's own scripts and API calls run under Polaris's origin, not yours.

## Sandbox attributes

The `sandbox` set above is the minimum that keeps the widget working:

| Token | Why it's needed |
|---|---|
| `allow-scripts` | The widget is a React app. |
| `allow-same-origin` | Lets the widget keep its session and talk to the Freighter extension. Without it the frame gets an opaque origin and wallet connect fails. |
| `allow-popups` | Freighter's approval window and outbound links (market details, Stellar explorer) open as popups. |
| `allow-popups-to-escape-sandbox` | Pages opened from the widget load normally instead of inheriting the sandbox. |
| `allow-forms` | Trade amount and email-login forms. |

Do **not** add `allow-top-navigation`; the widget never needs to navigate your page.

`referrerpolicy="strict-origin-when-cross-origin"` sends only your origin
(not full URL paths) to Polaris.

## Sizing

The widget is designed for **360×420**. It lays out responsively down to
about 300px wide; below that, content scrolls. Set `width="100%"` with a
`max-width` on a wrapper if you want it fluid.

**Auto-resize:** the widget posts `polaris:resize` with its content height on
mount and whenever that height changes (taller states such as the email
fallback, result reveal, or multi-line errors). The snippet's listener applies
that height to the iframe, so the widget grows and shrinks with its content.
Only the height is adjusted; the width stays whatever you set.

**Fixed height still needed when:**

- The host page can't run the listener script (no JavaScript, or a CSP that
  blocks inline scripts). The iframe then stays at the `height` attribute
  you set, so use `height="420"` or a value that fits the tallest state you
  want to show.
- You remove the listener but keep the iframe. Without it nothing updates the
  height.

## Wallet and login behavior

- **Freighter installed:** visitors connect and sign trades inside the
  iframe exactly as on the main app. Freighter is a browser extension, so no
  `allow=` permissions-policy attribute is required.
- **No Freighter:** the widget shows market odds read-only and offers an
  install link (opens in a new tab) and the email fallback.
- **Email login and third-party cookies:** the iframe is a third-party
  context. Browsers that block third-party cookies/storage (Safari, Firefox
  strict mode, Chrome with 3PC disabled) may not keep an email session inside
  the embed. Visitors can complete sign-in on the full Polaris site instead.

## Events

The widget posts a small set of lifecycle events to the parent window via
`window.parent.postMessage(...)`. Every message is a plain object with a
`type` field prefixed `polaris:`. Messages are sent with `targetOrigin '*'`,
so **always check `event.origin`** against the Polaris origin before trusting
a message.

| `type` | When it fires | Payload |
|---|---|---|
| `polaris:ready` | The widget has mounted and initialized. | `{ type }` |
| `polaris:connected` | A wallet has connected inside the embed. | `{ type }` |
| `polaris:trade` | A trade has been confirmed on-chain. | `{ type, side, txHash }` |
| `polaris:resolved` | The embedded market has resolved. | `{ type }` |
| `polaris:resize` | The widget mounts, and again whenever its content height changes. | `{ type, height }` |

`side` is `"yes"` or `"no"`; `txHash` is the Stellar transaction hash of the
confirmed trade. `height` is the widget's content height in CSS pixels
(a number). Payloads never include wallet addresses, balances, or
position sizes.

### Listening on the host page

```js
const POLARIS_ORIGIN = 'https://<polaris-origin>';

window.addEventListener('message', (event) => {
  if (event.origin !== POLARIS_ORIGIN) return;
  const data = event.data;
  if (!data || typeof data.type !== 'string') return;

  switch (data.type) {
    case 'polaris:ready':
      // Widget is up — safe to show it / start measuring.
      break;
    case 'polaris:connected':
      // A visitor connected a wallet inside the embed.
      break;
    case 'polaris:trade':
      // Conversion: { side, txHash }
      console.log('trade confirmed', data.side, data.txHash);
      break;
    case 'polaris:resolved':
      // The market resolved — update your own UI if needed.
      break;
    case 'polaris:resize':
      // Content height changed: { height }. The snippet's listener already
      // applies it; handle it here only for custom layouts.
      break;
  }
});
```
