'use client';
/**
 * Dispatcher navigation bar — shared across all dispatcher pages.
 */
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ThemeToggle } from '@ubercole/ui';
import { BarChart3, Bell, Car, LogOut, Map, MapPin, Megaphone, Route } from 'lucide-react';

const NAV_ITEMS = [
  { href: '/', label: 'Live Map', icon: Map },
  { href: '/trips', label: 'Trips', icon: Route },
  { href: '/drivers', label: 'Drivers', icon: Car },
  { href: '/alerts', label: 'Alerts', icon: Bell },
  { href: '/zones', label: 'Zones', icon: MapPin },
  { href: '/broadcast', label: 'Broadcast', icon: Megaphone },
  { href: '/reports', label: 'Reports', icon: BarChart3 },
];

const LINK_CLASS =
  'flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors';
const IDLE_CLASS =
  'text-text-secondary hover:bg-surface-input hover:text-text-primary';

export function DispatcherNav() {
  const pathname = usePathname();
  const router = useRouter();

  function signOut() {
    localStorage.removeItem('dispatcher_access_token');
    localStorage.removeItem('dispatcher_refresh_token');
    // Clear the cookie the middleware checks, then leave the guarded area.
    document.cookie = 'dispatcher_access_token=; path=/; max-age=0; SameSite=Lax';
    router.replace('/login');
  }

  return (
    <nav
      aria-label="Dispatcher"
      className="fixed bottom-0 left-0 right-0 z-50 flex items-center gap-1 overflow-x-auto border-t border-border bg-surface-card/95 px-4 py-2 backdrop-blur lg:top-0 lg:bottom-auto lg:border-b lg:border-t-0"
    >
      <Link href="/" className="mr-4 hidden items-center gap-2 whitespace-nowrap lg:flex">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-sm font-black text-primary-foreground">
          U
        </span>
        <span className="text-sm font-bold text-text-primary">UberCole Dispatch</span>
      </Link>

      {NAV_ITEMS.map((item) => {
        const active =
          item.href === '/'
            ? pathname === '/'
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={`${LINK_CLASS} ${active ? 'bg-primary/10 text-primary' : IDLE_CLASS}`}
          >
            <item.icon size={15} />
            {item.label}
          </Link>
        );
      })}

      <div className="ml-auto flex items-center gap-1 pl-2">
        <button
          type="button"
          onClick={signOut}
          aria-label="Sign out"
          className={`${LINK_CLASS} ${IDLE_CLASS}`}
        >
          <LogOut size={15} />
          <span className="hidden sm:inline">Sign out</span>
        </button>
        <ThemeToggle className="border-border text-muted-foreground hover:bg-muted dark:border-border dark:text-muted-foreground dark:hover:bg-elevated" />
      </div>
    </nav>
  );
}
