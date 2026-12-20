import { redirect } from 'next/navigation';

/**
 * The sidebar links here, but the create-market form still lives at `/create`
 * with its own admin-key input (see `lib/use-admin-key.ts`). Moving it under
 * `AdminKeyProvider` is #158; until then, send admins to the working page
 * rather than importing components that don't exist.
 */
export default function AdminCreatePage() {
  redirect('/create');
}
