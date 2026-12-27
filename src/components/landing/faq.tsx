import { Reveal } from './reveal';

const QUESTIONS = [
  {
    q: 'Is this real money?',
    a: 'No. Polaris runs on the Stellar test network and uses test XLM, which is free and has no real value. You can’t deposit or cash out. Don’t send real funds to a Polaris wallet.',
  },
  {
    q: 'Do I need to own crypto?',
    a: 'No. When you first sign in, we create a wallet and ask the test network’s faucet to fund it. If the faucet is busy, your wallet may start empty.',
  },
  {
    q: 'What is the difference between passkey and email sign-in?',
    a: 'With a passkey, only you hold the key that signs your trades. If you lose the passkey, we can’t recover the wallet. With email, our server holds the key (encrypted) and signs for you, so you are trusting us with that wallet.',
  },
  {
    q: 'What does a trade cost?',
    a: 'There is a trading fee, currently up to 1% and falling towards 0.2% as more XLM goes into a market. It stays in the market’s pool, and the pool goes to the Polaris treasury when the market closes. We pay the network fees. If your side loses, your shares pay nothing.',
  },
  {
    q: 'What can Polaris control?',
    a: 'An admin key can pause buying and selling in a market, which also stops you selling early. It can lower the fee but not raise it. It can’t withdraw the XLM locked in a market. Perpetual markets have no closing date, so the admin decides when to end one, and each share then pays 0.5 test XLM.',
  },
  {
    q: 'What if the price feed fails?',
    a: 'If a market still hasn’t settled after the grace period (currently one hour), anyone can cancel it. Each share then pays 0.5 test XLM, so you may get back more or less than you paid.',
  },
  {
    q: 'Has the code been audited?',
    a: 'No. The contracts are open source, but they have not had an external security audit. This is one reason Polaris only runs on the test network.',
  },
];

export function Faq() {
  return (
    <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-5 py-24 sm:px-8">
      <Reveal>
        <h2 className="text-center text-3xl font-bold tracking-tight sm:text-4xl">
          Frequently asked questions
        </h2>
      </Reveal>

      <div className="mt-12 divide-y divide-[var(--line)] border-y border-[var(--line)]">
        {QUESTIONS.map((item) => (
          <details key={item.q} className="group py-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold marker:content-none">
              {item.q}
              <svg
                aria-hidden
                viewBox="0 0 20 20"
                className="h-5 w-5 flex-none text-[var(--faint)] transition-transform duration-200 group-open:rotate-180"
              >
                <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="m5 7.5 5 5 5-5" />
              </svg>
            </summary>
            <p className="mt-3 max-w-2xl leading-relaxed text-[var(--ink-soft)]">{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
