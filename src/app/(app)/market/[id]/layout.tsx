import type { Metadata } from 'next';
import { api } from '@/lib/api';
import { centsToUsd } from '@/lib/format';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  try {
    const market = await api.getMarket(encodeURIComponent(id));
    const strike = centsToUsd(market.strikePriceCents);
    const expiry = new Date(market.expiry * 1000).toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', timeZone: 'UTC',
    });
    const title = `XLM ≥ ${strike} by ${expiry} · Polaris`;
    const description = `View odds for XLM reaching ${strike} by ${expiry} UTC.`;
    return { title, description, openGraph: { title, description } };
  } catch {
    return { title: 'Polaris' };
  }
}

export default function MarketLayout({ children }: { children: React.ReactNode }) {
  return children;
}
