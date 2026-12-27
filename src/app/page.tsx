import type { Metadata } from 'next';
import { TestnetNotice } from '@/components/testnet-notice';
import { LandingHeader } from '@/components/landing/landing-header';
import { Hero } from '@/components/landing/hero';
import { TrustStrip } from '@/components/landing/trust-strip';
import { HowItWorks } from '@/components/landing/how-it-works';
import { Features } from '@/components/landing/features';
import { TryItLive } from '@/components/landing/try-it-live';
import { ForBuilders } from '@/components/landing/for-builders';
import { Faq } from '@/components/landing/faq';
import { FinalCta } from '@/components/landing/final-cta';
import { LandingFooter } from '@/components/landing/landing-footer';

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
        <Hero />
        <TrustStrip />
        <HowItWorks />
        <Features />
        <TryItLive />
        <ForBuilders />
        <Faq />
        <FinalCta />
      </main>
      <LandingFooter />
    </>
  );
}
