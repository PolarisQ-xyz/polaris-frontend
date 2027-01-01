import type { Metadata } from 'next';
import Link from 'next/link';
import { Article, ArticleSection } from '@/components/landing/article';
import { buttonVariants } from '@/components/ui/button-variants';
import { githubUrl } from '../site-config';

export const metadata: Metadata = {
  title: 'For teachers',
  description: 'A 45-minute lesson on probability, prices and overconfidence, using live forecasts and free test money.',
  alternates: { canonical: '/teach' },
};

export default function TeachPage() {
  return (
    <Article
      title="Teach chance with a question nobody knows the answer to"
      intro="A 45-minute lesson for economics, statistics or personal finance, for students aged 16 and over. Nothing to install, and no real money anywhere."
    >
      <ArticleSection title="What students learn">
        <ul>
          <li>
            <strong>A price is a chance.</strong> If 10 XLM can become 19, you need to be right at least 53% of the time
            to break even. Students see that number before every forecast.
          </li>
          <li>
            <strong>Being sure is not being right.</strong> Students say how sure they are, then see how often they were
            right. This is called calibration, and weather forecasters are judged on it.
          </li>
          <li>
            <strong>One result proves little.</strong> A good forecast can lose and a bad one can win. It takes many to
            tell skill from luck.
          </li>
          <li>
            <strong>Fees cost you slowly.</strong> A coin-flip forecast loses a little on average, because of the fee.
          </li>
        </ul>
      </ArticleSection>

      <ArticleSection title="Before class">
        <ul>
          <li>
            Try one round yourself. Rounds open and close on their own, so check on the{' '}
            <Link href="/trade">current question</Link> that one closes during your lesson.
          </li>
          <li>
            Put students in pairs with one device each pair. One internet connection can only create 20 accounts an hour,
            so a whole class signing up separately will be stopped.
          </li>
          <li>
            Choose passkeys, not email, when signing up. Then students don’t give us a name or email address. Shared or
            managed school devices may block passkeys, so test one first.
          </li>
          <li>Check that your school is happy with a lesson that uses a prediction market, even one without real money.</li>
        </ul>
      </ArticleSection>

      <ArticleSection title="The lesson">
        <ol className="list-decimal space-y-3 pl-5">
          <li>
            <strong>Ten facts on paper (10 minutes).</strong> Read out ten true-or-false statements from your subject.
            For each, students write true or false and how sure they are, from 50% to 99%. Don’t give the answers yet.
          </li>
          <li>
            <strong>Forecast in pairs (10 minutes).</strong> Show the live question. Pairs must agree on a side and one
            number. Ask: what would change your mind?
          </li>
          <li>
            <strong>Read the price (10 minutes).</strong> Look at “you need to be right at least…”. Who thinks the price is
            good, and who thinks it is bad? Let them argue it out.
          </li>
          <li>
            <strong>Count the facts (10 minutes).</strong> Give the ten answers. Across the class, how many of the answers
            marked 70% were right? How many marked 90%? Most groups find they were too sure.
          </li>
          <li>
            <strong>Watch it close (5 minutes).</strong> The result comes from a public price feed, and nobody types it in.
            Then ask why this one result can’t show who is a good forecaster, when the ten facts could start to.
          </li>
        </ol>
        <p>
          Don’t score the class on the live question alone. Everyone who picked the same side is right or wrong together, so
          it counts as one result, not thirty.
        </p>
      </ArticleSection>

      <ArticleSection title="Questions to ask">
        <ul>
          <li>You were 90% sure and wrong. Was it a bad forecast?</li>
          <li>Why do you get less back for each XLM when you put more in?</li>
          <li>If everyone in class picks the same side, what happens to the price?</li>
          <li>Who earns the fee, and what does that say about real betting and trading?</li>
        </ul>
      </ArticleSection>

      <ArticleSection title="Keep it about judgement, not winnings">
        <p>
          Polaris uses the same mechanics as real prediction markets, and students should hear that plainly. With real
          money, many people who trade often lose. Score the class on how well their confidence matched their results,
          never on who ended with the most test XLM.
        </p>
      </ArticleSection>

      <ArticleSection title="What it can’t do yet">
        <ul>
          <li>There is no class list or teacher view. Each track record stays in the student’s own browser.</li>
          <li>Every question is about the price of XLM, a digital coin.</li>
          <li>The site is a beta on a test network, which can be slow or reset. Have a paper version ready.</li>
          <li>It has not been tried in a classroom yet. If you try it, tell us how it went on <a href={githubUrl}>GitHub</a>, without naming students.</li>
        </ul>
      </ArticleSection>

      <Link href="/trade" className={buttonVariants({ size: 'lg' })}>
        Try a round
      </Link>
    </Article>
  );
}
