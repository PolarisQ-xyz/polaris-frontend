import type { Metadata } from 'next';
import { Article, ArticleSection } from '@/components/landing/article';
import { githubUrl } from '../site-config';

// DRAFT: needs the owner's legal review. Describes what the code stores;
// keep it in step with polaris-oracle's email_wallets, email_login_codes and
// wallet_actions tables. It names no controller or contact, because none has
// been decided.
export const metadata: Metadata = {
  title: 'Privacy',
  description: 'What the Polaris testnet beta stores about you, and who can see it.',
  alternates: { canonical: '/privacy' },
};

export default function PrivacyPage() {
  return (
    <Article
      title="Privacy"
      intro="Last updated 1 January 2027. What the Polaris testnet beta stores, and who can see it."
    >
      <ArticleSection title="If you use a passkey">
        <ul>
          <li>
            We receive the passkey&rsquo;s public key and use it to create your wallet. We may keep
            it with the passkey&rsquo;s ID so you can sign back in. We never receive your
            fingerprint, your face or the private key.
          </li>
          <li>
            Your browser stores your wallet address, your passkey ID and a list of the markets
            you&rsquo;ve traded on your device. They stay there after you sign out, so that you can get back into the same wallet. Clearing this
            site&rsquo;s data in your browser removes them.
          </li>
        </ul>
      </ArticleSection>

      <ArticleSection title="How sure you said you were">
        <p>
          Your confidence in each forecast, and the track record made from it, are saved only in
          your browser. They are never sent to us, your teacher or the test network. Clearing this
          site&rsquo;s data removes them.
        </p>
      </ArticleSection>

      <ArticleSection title="If you use email">
        <ul>
          <li>We store your email address with your wallet address and public key.</li>
          <li>
            We create and store the wallet&rsquo;s private key, encrypted. Our server decrypts it to
            sign your trades, so we control this wallet.
          </li>
          <li>
            We store a scrambled (hashed) copy of each sign-in code. A code works for about 10
            minutes.
          </li>
          <li>
            Your address and the code pass through the service that sends our email. They can also
            appear in our server logs if email sending is not set up.
          </li>
          <li>A sign-in cookie keeps you signed in for about 30 days, or until you sign out.</li>
        </ul>
      </ArticleSection>

      <ArticleSection title="Your trades">
        <p>
          For each action you take through this site, we keep a log entry with the wallet address,
          market, type of action, amount, fee rate, transaction ID, time, and whether you used a
          passkey or email.
        </p>
        <p>
          Wallet addresses, trades and balances are also written to the Stellar test network. That
          record is public and we can&rsquo;t delete it. We don&rsquo;t write your email address to
          it.
        </p>
      </ArticleSection>

      <ArticleSection title="Technical data">
        <p>
          Our server uses your IP address to limit how often some requests can be made. It holds that
          in memory, not in our database. The companies that host the site and server, currently
          Vercel and Fly.io, also process IP addresses and may keep their own logs.
        </p>
        <p>The site has no advertising or analytics trackers.</p>
      </ArticleSection>

      <ArticleSection title="Who can see it">
        <ul>
          <li>People who run Polaris can see email addresses, wallet addresses and the activity log.</li>
          <li>
            The test network&rsquo;s faucet receives your wallet address so it can send test XLM.
          </li>
          <li>Anyone can look up a wallet address and its trades on the test network.</li>
        </ul>
      </ArticleSection>

      <ArticleSection title="How long we keep it">
        <p>
          We don&rsquo;t delete accounts or the activity log automatically, and there is no delete
          button yet. If you would rather not share an email address, use a passkey.
        </p>
        <p>
          You can ask questions on <a href={githubUrl}>GitHub</a>. Issues there are public, so
          don&rsquo;t include personal details.
        </p>
      </ArticleSection>
    </Article>
  );
}
