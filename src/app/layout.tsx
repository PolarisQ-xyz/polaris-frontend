import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { QueryProvider } from '@/lib/query-provider';
import { WalletProvider } from '@/lib/wallet-provider';
import { DisplayCurrencyProvider } from '@/lib/display-currency';
import './globals.css';

export const metadata: Metadata = {
  applicationName: 'Polaris',
  title: 'Polaris',
  description: 'A trustless prediction market on XLM/USD, settled by Pyth Lazer.',
  manifest: '/manifest.webmanifest',
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fbfbfd' },
    { media: '(prefers-color-scheme: dark)', color: '#0e1016' },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Set per request by src/proxy.ts. Reading headers() also opts every page
  // into dynamic rendering, which a per-request nonce requires.
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <html lang="en" suppressHydrationWarning>
      {/* reads localStorage before first paint to avoid theme flash */}
      <script nonce={nonce} dangerouslySetInnerHTML={{ __html:`try{var t=localStorage.getItem('theme');if(t)document.documentElement.setAttribute('data-theme',t);}catch(e){}` }} />
      <body>
        <QueryProvider>
          <DisplayCurrencyProvider>
            <WalletProvider>{children}</WalletProvider>
          </DisplayCurrencyProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
