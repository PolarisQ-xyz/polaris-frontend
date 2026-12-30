import Link from 'next/link';
import { StatusPage } from '@/components/landing/status-page';
import { buttonVariants } from '@/components/ui/button-variants';

export const metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <StatusPage title="Page not found" body="This link is wrong, or the page has moved.">
      <Link href="/trade" className={buttonVariants({ variant: 'primary' })}>
        Open the app
      </Link>
      <Link href="/" className={buttonVariants({ variant: 'outline' })}>
        Polaris home
      </Link>
    </StatusPage>
  );
}
