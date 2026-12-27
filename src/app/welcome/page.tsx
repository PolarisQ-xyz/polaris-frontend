import { permanentRedirect } from 'next/navigation';

/** The landing page used to live here. It is now `/`; old links keep working. */
export default function WelcomePage() {
  permanentRedirect('/');
}
