import type { Metadata } from 'next';
import Link from 'next/link';
import { Article, ArticleSection } from '@/components/landing/article';
import { githubUrl } from '../site-config';

// DRAFT: needs the owner's legal review. It names no operator, contact or
// governing law, because none has been decided.
export const metadata: Metadata = {
  title: 'Terms',
  description: 'Terms for using the Polaris testnet beta.',
  alternates: { canonical: '/terms' },
};

export default function TermsPage() {
  return (
    <Article title="Terms" intro="Last updated 1 January 2027. These terms cover the Polaris testnet beta.">
      <ArticleSection title="It is a test">
        <p>
          Polaris runs on the Stellar test network. Test XLM is free, has no real value, and
          can&rsquo;t be exchanged for money through Polaris. Winning or losing here has no cash
          value.
        </p>
      </ArticleSection>

      <ArticleSection title="Never send real funds">
        <p>
          A Polaris wallet exists only on the test network. If you send real XLM or any other real
          asset to its address, expect to lose it. We can&rsquo;t return it.
        </p>
      </ArticleSection>

      <ArticleSection title="Things can break or disappear">
        <ul>
          <li>The contracts have not had an external security audit and may contain bugs.</li>
          <li>
            Markets can be paused, cancelled or settled late. If a market is cancelled, or the admin
            ends a perpetual market, each share pays 0.5 test XLM.
          </li>
          <li>
            The test network can be reset, which erases wallets, positions and balances. We may also
            change or stop the beta without notice.
          </li>
          <li>The service is provided as is, with no guarantee that it works or stays available.</li>
        </ul>
      </ArticleSection>

      <ArticleSection title="Your account">
        <ul>
          <li>If you use a passkey, keep it safe. We can&rsquo;t recover the wallet without it.</li>
          <li>
            If you use email, our server holds the wallet&rsquo;s key and signs for you. Anyone who
            can read your email can sign in.
          </li>
        </ul>
      </ArticleSection>

      <ArticleSection title="Fair use">
        <p>
          Don&rsquo;t overload the service, drain the faucet with automated accounts, or try to get
          into other people&rsquo;s accounts. We may block access that does.
        </p>
      </ArticleSection>

      <ArticleSection title="Using it in class">
        <p>
          Polaris is meant for people aged 16 and over. If you use it with students, you are
          responsible for having your school&rsquo;s permission and, where it is needed, their
          parents&rsquo;. It teaches how chance and prices work. It is not an accredited course.
        </p>
      </ArticleSection>

      <ArticleSection title="Not advice">
        <p>
          Nothing here is financial, legal or tax advice. You are responsible for checking that you
          are allowed to use a prediction market where you live, even one without real money.
        </p>
      </ArticleSection>

      <ArticleSection title="Source code and questions">
        <p>
          The code is open source on <a href={githubUrl}>GitHub</a>, each part under the licence in
          its repository. You can ask questions there. See also the{' '}
          <Link href="/privacy">privacy</Link> page.
        </p>
      </ArticleSection>
    </Article>
  );
}
