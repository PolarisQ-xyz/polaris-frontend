const QUESTIONS = [
  {
    q: 'Is this real money?',
    a: 'No. Polaris runs on the Stellar test network with test XLM, which is free and worth nothing. You can’t deposit or cash out. Don’t send real funds to a Polaris account.',
  },
  {
    q: 'Can I change my mind?',
    a: 'Yes. You can sell until the market closes, for whatever your bet is worth then. That can be less than you paid. Trading can also be paused by our admin key, which stops you selling early.',
  },
  {
    q: 'Who holds my account?',
    a: 'With a passkey, only you can sign bets, and if you lose the passkey we can’t recover the account. With email, our server holds the key, encrypted, and signs for you, so you are trusting us.',
  },
  {
    q: 'What does it cost?',
    a: 'A fee of up to 1% on each bet or sale, already included in the numbers you see. It goes to the Polaris treasury when the market ends. We pay the network fees.',
  },
  {
    q: 'What can go wrong?',
    a: 'If no price arrives within the grace period, currently one hour after the close, the market is cancelled and each XLM of possible payout returns 0.50, which can be more or less than you paid. The contracts have not had an external security audit, which is one reason this is test money only.',
  },
];

export function Faq() {
  return (
    <section className="mx-auto max-w-3xl px-4 py-14 sm:py-20">
      <h2 className="text-3xl font-bold tracking-tight">Good to know</h2>

      <div className="mt-6 divide-y divide-[var(--line)] border-y border-[var(--line)]">
        {QUESTIONS.map((item) => (
          <details key={item.q} className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-lg font-semibold marker:content-none">
              {item.q}
              <svg
                aria-hidden
                viewBox="0 0 20 20"
                className="h-5 w-5 flex-none text-[var(--faint)] transition-transform duration-200 group-open:rotate-180"
              >
                <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="m5 7.5 5 5 5-5" />
              </svg>
            </summary>
            <p className="max-w-2xl pb-5 leading-relaxed text-[var(--muted)]">{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
