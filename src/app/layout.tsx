import type { Metadata, Viewport } from 'next';
import { QueryProvider } from '@/lib/query-provider';
import { WalletProvider } from '@/lib/wallet-provider';
import { siteDescription, siteUrl } from './site-config';
import './globals.css';

const title = 'Polaris: predict XLM with free test money';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: title, template: '%s · Polaris' },
  description: siteDescription,
  applicationName: 'Polaris',
  openGraph: { type: 'website', siteName: 'Polaris', title, description: siteDescription },
  twitter: { card: 'summary_large_image', title, description: siteDescription },
  // iOS home-screen install: open full-screen (no Safari chrome). The default
  // status-bar style keeps content below the status bar, so no safe-area
  // padding is needed.
  appleWebApp: { capable: true, title: 'Polaris', statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fbfbfd' },
    { media: '(prefers-color-scheme: dark)', color: '#0e1016' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <QueryProvider>
          <WalletProvider>{children}</WalletProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
