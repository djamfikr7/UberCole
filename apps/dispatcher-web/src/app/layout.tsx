import type { Metadata } from 'next';
import './globals.css';
import { DispatcherNav } from '@/components/dispatcher-nav';

export const metadata: Metadata = {
  title: 'UberCole Dispatcher',
  description: 'Real-time fleet dispatch console',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-slate-900 text-slate-100">
        <DispatcherNav />
        <main className="lg:pt-12">{children}</main>
      </body>
    </html>
  );
}
