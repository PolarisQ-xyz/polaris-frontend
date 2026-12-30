import { LiveQuestion } from './live-question';

export function Hero() {
  return (
    <section className="mx-auto grid max-w-5xl gap-8 px-4 pb-16 pt-10 sm:pt-16 lg:grid-cols-2 lg:items-center lg:gap-16 lg:pb-24 lg:pt-24">
      <div>
        <h1 className="text-balance text-[clamp(2.75rem,8vw,4.75rem)] font-extrabold leading-[0.98] tracking-tight">
          Above or below? Call it.
        </h1>
        <p className="mt-5 max-w-md text-pretty text-xl leading-snug text-[var(--muted)]">
          One question at a time about the price of XLM. Bet free test money, and collect if you&rsquo;re right.
        </p>
      </div>
      <LiveQuestion />
    </section>
  );
}
