import type { Metadata } from 'next';
import { TestnetNotice } from '@/components/testnet-notice';
import { LiveQuestion } from '@/components/landing/live-question';
import { LandingHeader } from '@/components/landing/landing-header';
import { Lessons } from '@/components/landing/lessons';
import { Faq } from '@/components/landing/faq';
import { SiteFooter } from '@/components/site-footer';

export const metadata: Metadata = {
  alternates: { canonical: '/' },
};

export default function LandingPage() {
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[var(--surface)] focus:px-4 focus:py-2 focus:shadow-lg"
      >
        Skip to content
      </a>
      <TestnetNotice />
      <LandingHeader />
      <main id="main" tabIndex={-1} className="outline-none">
        <section className="graph-paper border-b border-[var(--line)]">
          <div className="mx-auto max-w-3xl px-4 pb-12 pt-8 sm:pb-20 sm:pt-16">
            <h1 className="text-balance text-[clamp(2.75rem,11vw,5.5rem)] font-extrabold leading-none tracking-tight">
              How <span className="highlight">sure</span> are you?
            </h1>
            <p className="mb-8 mt-5 max-w-xl text-pretty text-lg text-[var(--ink-soft)] sm:mb-10 sm:text-xl">
              Forecast a real price, say how sure you are, and find out if you’re right as often as you think. Free test
              money, made for economics and statistics classes.
            </p>
            <LiveQuestion />
          </div>
        </section>
        <Lessons />
        <Faq />
      </main>
      <SiteFooter />
    </>
  );
}
