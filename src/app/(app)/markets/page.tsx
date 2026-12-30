import { permanentRedirect } from 'next/navigation';

/** The list of markets is now part of the home screen; old links keep working. */
export default function MarketsPage() {
  permanentRedirect('/trade');
}
