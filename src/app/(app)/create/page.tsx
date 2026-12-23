import { redirect } from 'next/navigation';

/**
 * Market creation moved under the admin dashboard (#323). Old links and
 * bookmarks to `/create` land on `/admin/create`, which asks for the admin
 * key once through the admin layout.
 */
export default function CreateRedirectPage() {
  redirect('/admin/create');
}
