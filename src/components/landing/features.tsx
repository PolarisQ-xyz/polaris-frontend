import { Card, CardBody } from '@/components/ui/card';
import { Reveal } from './reveal';

const FEATURES: { title: string; body: string; icon: React.ReactNode }[] = [
  {
    title: 'Passkey sign-in',
    body: 'Your passkey signs your trades. The private key stays with your device or passkey manager, so there is no seed phrase and no extension.',
    icon: (
      <path d="M12 2a5 5 0 0 0-5 5v2H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5Zm-3 7V7a3 3 0 1 1 6 0v2Zm3 4a2 2 0 1 1 0 4a2 2 0 0 1 0-4Z" />
    ),
  },
  {
    title: 'Sell before the close',
    body: 'You trade against a pool, so you don’t have to wait for another person to take the other side. Large trades move the price more.',
    icon: <path d="M3 17l6-6 4 4 8-8M21 7v6h-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />,
  },
  {
    title: 'Backed by locked XLM',
    body: 'The contract holds 1 test XLM for every YES and NO pair it creates. That is what pays the winning shares.',
    icon: <path d="M12 2 4 5v6c0 5 3.4 8.7 8 10 4.6-1.3 8-5 8-10V5l-8-3Zm-1.2 13.3-3-3 1.4-1.4 1.6 1.6 4.6-4.6 1.4 1.4-6 6Z" />,
  },
  {
    title: 'A small trading fee',
    body: 'Currently up to 1% per trade. The rate falls towards 0.2% as more XLM goes into a market. Fees stay in the pool, which goes to the Polaris treasury at the close.',
    icon: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />,
  },
  {
    title: 'Works on other sites',
    body: 'Put an open market on your own page with one iframe. Visitors can sign in and trade without leaving.',
    icon: <path d="M8 4 3 12l5 8M16 4l5 8-5 8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />,
  },
  {
    title: 'If a market can’t settle',
    body: 'Anyone can cancel it after a grace period, currently one hour. Every share then pays 0.5 test XLM, whichever side you hold.',
    icon: <path d="M12 2a10 10 0 1 0 10 10M22 2v6h-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />,
  },
];

export function Features() {
  return (
    <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-24 sm:px-8">
      <Reveal>
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Why Polaris</h2>
          <p className="mt-4 text-lg text-[var(--ink-soft)]">
            How the beta works, including the parts that cost you something.
          </p>
        </div>
      </Reveal>

      <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f, i) => (
          <Reveal key={f.title} delayMs={(i % 3) * 80}>
            <Card className="h-full transition-all duration-200 hover:-translate-y-1 hover:shadow-md">
              <CardBody>
                <div
                  aria-hidden
                  className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                >
                  <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
                    {f.icon}
                  </svg>
                </div>
                <h3 className="font-semibold">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--ink-soft)]">{f.body}</p>
              </CardBody>
            </Card>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
