import { permanentRedirect } from 'next/navigation';

/** Renamed. Kept so saved links still work. */
export default function BetsPage() {
  permanentRedirect('/forecasts');
}
