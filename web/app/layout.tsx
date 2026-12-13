import type { Metadata, Viewport } from 'next';
import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import './globals.css';
import { Providers } from '../components/providers';

export const metadata: Metadata = {
  title: 'Fanaye Operations',
  description: 'Company operations, workforce, KPI and customer management',
  applicationName: 'Fanaye Operations',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'Fanaye Operations',
    statusBarStyle: 'default',
  },
  icons: {
    icon: '/fanaye.png',
    apple: '/fanaye.png',
  },
};

export const viewport: Viewport = {
  themeColor: '#0d3a2b',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
