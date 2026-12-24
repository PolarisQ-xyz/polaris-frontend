import { CreateMarketForm } from '@/components/create-market-form';

/**
 * The sidebar's "Create Market" page. `admin/layout.tsx` already gates every
 * `/admin/*` route behind the admin key, so this renders the form directly.
 */
export default function AdminCreatePage() {
  return <CreateMarketForm />;
}
