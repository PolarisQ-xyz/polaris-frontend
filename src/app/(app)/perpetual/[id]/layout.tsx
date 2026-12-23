import type { Metadata } from 'next';
import { api } from '@/lib/api';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  try {
    const market = await api.getPerpetual(encodeURIComponent(id));
    const title = `XLM/USD perpetual · ${market.contractId.slice(-6)} · Polaris`;
    const description = 'View odds and liquidity for this continuous XLM/USD market with no expiry.';
    return { title, description, openGraph: { title, description } };
  } catch {
    return { title: 'Polaris' };
  }
}

export default function PerpetualLayout({ children }: { children: React.ReactNode }) {
  return children;
}
