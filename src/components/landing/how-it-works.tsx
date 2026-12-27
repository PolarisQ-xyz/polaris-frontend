import { Reveal } from './reveal';

const STEPS = [
  {
    title: 'Sign in',
    body: 'Use a passkey, such as Face ID, Touch ID or a security key. We create a test wallet and ask the test network’s faucet to fund it.',
  },
  {
    title: 'Pick YES or NO',
    body: 'Each market asks whether XLM will be at or above a set price when it closes. Odds move with every trade, and you can sell before the close.',
  },
  {
    title: 'Collect if you’re right',
    body: 'After the close, an on-chain price feed decides the result. Each winning share can be redeemed for 1 test XLM. Losing shares pay nothing.',
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-24 sm:px-8">
      <Reveal>
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">How it works</h2>
          <p className="mt-4 text-lg text-[var(--ink-soft)]">
            Each XLM market runs for about 24 hours.
          </p>
        </div>
      </Reveal>

      <ol className="mt-16 grid gap-10 sm:grid-cols-3 sm:gap-6">
        {STEPS.map((step, i) => (
          <li key={step.title} className="text-center sm:text-left">
            <Reveal delayMs={i * 100}>
              <span
                aria-hidden
                className="mb-5 inline-flex h-11 w-11 items-center justify-center rounded-full text-base font-bold text-white"
                style={{ background: 'linear-gradient(135deg, #5b4fe0, #8b7bff)' }}
              >
                {i + 1}
              </span>
              <h3 className="text-lg font-semibold">{step.title}</h3>
              <p className="mt-2 leading-relaxed text-[var(--ink-soft)]">{step.body}</p>
            </Reveal>
          </li>
        ))}
      </ol>
    </section>
  );
}
