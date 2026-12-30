'use client';

import { use } from 'react';
import { useSearchParams } from 'next/navigation';
import { MarketScreen } from '@/components/market-screen';

export default function MarketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const query = useSearchParams();
  const side = query.get('side');
  return (
    <MarketScreen
      id={id}
      // Set by "Next round is open" on the round before; see TradeCard.
      rolloverFrom={query.get('rolloverFrom') ?? undefined}
      // Set by the landing page, where the visitor already made their call.
      side={side === 'Yes' || side === 'No' ? side : undefined}
    />
  );
}
