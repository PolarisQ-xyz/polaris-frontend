import type { Metadata } from 'next';
import Link from 'next/link';
import { Article, ArticleSection } from '@/components/landing/article';
import { githubUrl } from '../site-config';

export const metadata: Metadata = {
  title: 'How Polaris works',
  description: 'How forecasts, prices, fees, sign-in and settlement work in the Polaris testnet beta.',
  alternates: { canonical: '/docs' },
};

export default function DocsPage() {
  return (
    <Article
      title="How Polaris works"
      intro="You practise forecasting on yes-or-no questions about the price of XLM. This is a beta on the Stellar test network, and the XLM in it has no real value."
    >
      <ArticleSection title="How sure you are">
        <p>
          Before each forecast you say how sure you are, from 50% to 99%. When the question closes,
          Polaris counts how often your forecasts at each level came true. If your 70% forecasts
          come true about 70% of the time, you are well calibrated. This never affects what a
          forecast pays, and it is saved only in your browser.
        </p>
        <p>
          The page also shows how often you need to be right to break even: what you pay divided by
          what you would get back. Teachers can use the <Link href="/teach">ready-made lesson</Link>.
        </p>
      </ArticleSection>

      <ArticleSection title="Markets">
        <p>
          Each market asks whether XLM will be at or above a set price, in US dollars, at a set
          time. Forecasting a side buys shares of it with test XLM: YES shares for “or more”, NO
          shares for “below”. After the close, each winning share can be redeemed for 1 test XLM and
          losing shares pay nothing.
        </p>
        <p>
          The contract stores that price in whole cents and rounds the closing price to the nearest
          cent before comparing them. A market stored as $0.11 is therefore won from $0.105, which is
          the price the app shows.
        </p>
      </ArticleSection>

      <ArticleSection title="Prices and fees">
        <p>
          You trade against a pool of YES and NO shares, not against another person. Your trade
          moves the odds, and a large trade moves them more. The pool starts with test XLM from the
          Polaris treasury.
        </p>
        <ul>
          <li>
            <strong>Buying</strong> locks your XLM in the contract, creates the same number of YES
            and NO shares, and swaps the side you don&rsquo;t want for more of the side you do.
          </li>
          <li>
            <strong>Selling</strong> swaps your shares back for XLM at the current odds. You can sell
            until the market closes, unless trading is paused or your sale is too large for the
            pool.
          </li>
          <li>
            <strong>Fees</strong> are taken from each buy and sell. The rate is currently up to 1%
            and falls towards 0.2% as more XLM goes into the market. Fees stay in the pool, and the
            pool goes to the Polaris treasury when the market settles or is cancelled.
          </li>
        </ul>
      </ArticleSection>

      <ArticleSection title="Settlement">
        <p>
          The result comes from Reflector, a price feed on the Stellar network. The contract can
          also take a price in the Pyth format, but only if it is close to Reflector&rsquo;s. The
          Polaris server normally submits the result, and anyone else can too.
        </p>
        <p>
          If a market is still not settled after its grace period, currently one hour, anyone can
          cancel it. Every share then pays 0.5 test XLM, whichever side it is on. That can be more
          or less than you paid.
        </p>
      </ArticleSection>

      <ArticleSection title="Perpetual markets">
        <p>
          A perpetual market has no price question and no closing date. You trade YES and NO against
          a pool, and the odds only reflect other people&rsquo;s trades. When the admin ends the
          market, every share pays 0.5 test XLM.
        </p>
      </ArticleSection>

      <ArticleSection title="Signing in">
        <p>
          Your account is a wallet contract on the test network. We pay to create it and we pay the
          network fee for each trade. We also ask the test network&rsquo;s faucet to put test XLM in
          it.
        </p>
        <ul>
          <li>
            <strong>Passkey:</strong> your device or passkey manager holds the private key and signs
            each trade. If you lose the passkey, we can&rsquo;t recover the wallet.
          </li>
          <li>
            <strong>Email:</strong> our server creates and holds the private key, encrypted, and
            signs trades for you after you sign in with a code. This is a custodial wallet: we could
            move what is in it, and so could anyone who broke into our server.
          </li>
        </ul>
      </ArticleSection>

      <ArticleSection title="What you have to trust">
        <ul>
          <li>
            An admin key can pause buying and selling in a market. Settling, cancelling and
            redeeming still work while it is paused.
          </li>
          <li>The admin can lower a market&rsquo;s fee but can&rsquo;t raise it.</li>
          <li>The admin has no function to withdraw the XLM locked in a market.</li>
          <li>The admin can end a perpetual market at any time.</li>
          <li>This website depends on the Polaris server to read markets and send your trades.</li>
          <li>
            The contracts, including the wallet contract, have not had an external security audit.
          </li>
          <li>
            The test network can be reset at any time. A reset erases every wallet, market and
            balance.
          </li>
        </ul>
      </ArticleSection>

      <ArticleSection title="My forecasts">
        <p>
          For an open market, the value shown is an estimate at the current odds. Selling a large
          position moves the odds, so you would get less. For a settled or cancelled market, it is
          the amount you can redeem.
        </p>
      </ArticleSection>

      <ArticleSection title="Put a market on your site">
        <p>
          Open a market, then “How the result is decided”, and copy its embed code. Keep the{' '}
          <code>allow</code> attribute, or passkeys won&rsquo;t work inside the frame. Some browsers
          keep embedded sites separate, so visitors may need to sign in again there. For the same reason
          an embedded market doesn&rsquo;t ask how sure you are or add to your track record.
        </p>
      </ArticleSection>

      <ArticleSection title="Source code">
        <p>
          The contracts, server and website are open source on <a href={githubUrl}>GitHub</a>. See
          also the <Link href="/terms">terms</Link> and <Link href="/privacy">privacy</Link> pages.
        </p>
      </ArticleSection>
    </Article>
  );
}
