import Link from 'next/link';
import { Logo } from '@/components/logo';
import { buttonVariants } from '@/components/ui/button-variants';

export function LandingHeader() {
  return (
    <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
      <Link href="/" className="inline-flex min-h-11 items-center">
        <Logo />
      </Link>
      <Link href="/trade" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
        Open app
      </Link>
    </header>
  );
}
