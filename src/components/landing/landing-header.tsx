import Link from 'next/link';
import { Logo } from '@/components/logo';
import { buttonVariants } from '@/components/ui/button-variants';

export function LandingHeader() {
  return (
    <header className="mx-auto flex flex-wrap max-w-3xl items-center justify-between px-4 py-3">
      <Link href="/" className="inline-flex min-h-11 items-center">
        <Logo />
      </Link>
      <div className="flex items-center gap-4">
        <Link href="/teach" className="inline-flex min-h-11 items-center font-semibold text-[var(--muted)] hover:text-[var(--ink)]">
          For teachers
        </Link>
        <Link href="/trade" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
          Open app
        </Link>
      </div>
    </header>
  );
}
