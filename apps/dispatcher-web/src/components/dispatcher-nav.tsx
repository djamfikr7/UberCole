'use client';
/**
 * Dispatcher navigation bar — shared across all dispatcher pages.
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ThemeToggle } from '@ubercole/ui';

const NAV_ITEMS = [
  { href: '/', label: 'Live Map' },
  { href: '/drivers', label: 'Drivers' },
  { href: '/alerts', label: 'Alerts' },
  { href: '/zones', label: 'Zones' },
  { href: '/broadcast', label: 'Broadcast' },
  { href: '/reports', label: 'Reports' },
];

export function DispatcherNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 bg-surface-card/95 backdrop-blur border-t border-border px-6 py-2 flex items-center gap-1 lg:top-0 lg:bottom-auto lg:border-t-0 lg:border-b">
      <span className="font-bold text-text-primary mr-6 hidden lg:block">UberCole Dispatch</span>
      {NAV_ITEMS.map(item => {
        const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`px-3 py-1.5 rounded text-sm transition-colors ${active ? 'bg-primary text-primary-foreground' : 'text-text-secondary hover:text-text-primary hover:bg-surface-input'}`}
          >
            {item.label}
          </Link>
        );
      })}
      <ThemeToggle className="ml-auto border-border text-muted-foreground hover:bg-muted dark:border-border dark:text-muted-foreground dark:hover:bg-elevated" />
    </nav>
  );
}
