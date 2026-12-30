import type { Metadata } from 'next';
import { TestnetNotice } from '@/components/testnet-notice';
import { LiveQuestion } from '@/components/landing/live-question';
import { LandingHeader } from '@/components/landing/landing-header';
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
        <section className="mx-auto max-w-3xl px-4 pb-16 pt-8 sm:pb-24 sm:pt-20">
          <LiveQuestion />
        </section>
        <Faq />
      </main>
      <SiteFooter />
    </>
  );
}
