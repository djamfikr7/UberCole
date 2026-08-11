import type { Metadata } from 'next';
import './globals.css';
import { DispatcherNav } from '@/components/dispatcher-nav';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: 'UberCole Dispatcher',
  description: 'Real-time fleet dispatch console',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="bg-surface-background text-text-primary">
        <Providers>
          <DispatcherNav />
          <main className="lg:pt-12">{children}</main>
        </Providers>
      </body>
    </html>
  );
}
