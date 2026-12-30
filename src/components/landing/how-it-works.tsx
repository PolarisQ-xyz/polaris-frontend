const STEPS = [
  { title: 'Pick a side', body: 'You see the price now, the line it has to beat, and what each side pays.' },
  { title: 'Bet test XLM', body: 'Sign in with your face or fingerprint. We put free test XLM in your account.' },
  { title: 'See who was right', body: 'A public price feed decides. If you’re right you collect. If you’re wrong you lose what you bet.' },
];

export function HowItWorks() {
  return (
    <section aria-labelledby="how" className="border-y border-[var(--line)] bg-[var(--surface)]">
      <div className="mx-auto max-w-5xl px-4 py-14 sm:py-20">
        <h2 id="how" className="text-3xl font-bold tracking-tight">
          How it works
        </h2>
        <ol className="mt-8 grid gap-8 sm:grid-cols-3">
          {STEPS.map((step) => (
            <li key={step.title}>
              <h3 className="text-xl font-semibold">{step.title}</h3>
              <p className="mt-2 text-pretty leading-relaxed text-[var(--muted)]">{step.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
