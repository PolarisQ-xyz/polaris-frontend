import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button-variants';

const LESSONS = [
  {
    title: 'A price is a chance',
    text: 'If 10 can become 19, you need to be right at least 53% of the time to break even. You see that number before you commit.',
  },
  {
    title: 'Sure isn’t the same as right',
    text: 'Say 70%, and about 7 in 10 of those forecasts should come true. Your track record shows whether they do.',
  },
  {
    title: 'One result proves little',
    text: 'Good forecasts lose and bad ones win. After ten, a pattern starts to show.',
  },
];

export function Lessons() {
  return (
    <section className="mx-auto max-w-3xl px-4 pt-14 sm:pt-20">
      <h2 className="text-3xl font-bold tracking-tight">What you’ll get better at</h2>
      <dl className="mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-3">
        {LESSONS.map((l) => (
          <div key={l.title} className="border-t-4 border-[var(--star)] pt-3">
            <dt className="text-lg font-semibold">{l.title}</dt>
            <dd className="mt-1 leading-relaxed text-[var(--muted)]">{l.text}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[var(--accent-soft)] p-5 sm:p-6">
        <div>
          <h3 className="text-xl font-bold">Teaching economics or statistics?</h3>
          <p className="mt-1 text-[var(--ink-soft)]">There’s a 45-minute lesson ready to use.</p>
        </div>
        <Link href="/teach" className={buttonVariants()}>
          See the lesson
        </Link>
      </div>
    </section>
  );
}
