'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/hooks/use-auth';
import { ThemeToggle } from '@ubercole/ui';
import { Banknote, Bell, Car, CreditCard, DollarSign, Flag, FileText, Gift, HandCoins, LifeBuoy, LogOut, MapPin, Route, Settings, ShieldAlert, ShieldCheck, Star, Store, Trophy, UserCog, Users, Wallet, Zap, BarChart3 } from 'lucide-react';
import { cn } from '@/lib/cn';

const NAV: { section: string; items: { href: string; label: string; icon: typeof Car }[] }[] = [
  {
    section: 'Overview',
    items: [
      { href: '/', label: 'Dashboard', icon: MapPin },
      { href: '/analytics', label: 'Analytics', icon: BarChart3 },
    ],
  },
  {
    section: 'Operations',
    items: [
      { href: '/users', label: 'Users', icon: Users },
      { href: '/drivers', label: 'Drivers', icon: Car },
      { href: '/trips', label: 'Trips', icon: Route },
      { href: '/verification', label: 'Verification', icon: ShieldCheck },
      { href: '/trust', label: 'Trust & Safety', icon: ShieldAlert },
      { href: '/ratings', label: 'Ratings', icon: Star },
      { href: '/support', label: 'Support', icon: LifeBuoy },
    ],
  },
  {
    section: 'Commerce',
    items: [
      { href: '/pricing', label: 'Pricing', icon: DollarSign },
      { href: '/cities', label: 'Cities', icon: MapPin },
      { href: '/surge-zones', label: 'Surge Zones', icon: Zap },
      { href: '/promotions', label: 'Promotions', icon: Gift },
      { href: '/loyalty', label: 'Loyalty & SOS', icon: Trophy },
    ],
  },
  {
    section: 'Finance',
    items: [
      { href: '/payments', label: 'Payments', icon: CreditCard },
      { href: '/settlements', label: 'Settlements', icon: Banknote },
      { href: '/payouts', label: 'Payouts', icon: HandCoins },
      { href: '/merchants', label: 'Merchants', icon: Store },
      { href: '/wallet-topups', label: 'Wallet Top-Ups', icon: Wallet },
    ],
  },
  {
    section: 'System',
    items: [
      { href: '/audit-log', label: 'Audit Log', icon: FileText },
      { href: '/feature-flags', label: 'Feature Flags', icon: Flag },
      { href: '/admins', label: 'Admins & Roles', icon: UserCog },
      { href: '/notifications', label: 'Notifications', icon: Bell },
      { href: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

function initials(name: string | undefined): string {
  if (!name) return 'A';
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

/** Server-verified session guard: middleware only checks cookie presence. */
export function useServerAuthGuard(): { user: ReturnType<typeof useAuth.getState>['user']; checked: boolean } {
  const router = useRouter();
  const { user, logout, hydrate } = useAuth();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const verifiedUser = await hydrate();
        if (!cancelled && verifiedUser?.role !== 'ADMIN') {
          await logout();
          router.replace('/forbidden');
        }
      } catch {
        if (!cancelled) {
          await logout();
          router.replace('/login');
        }
      } finally {
        if (!cancelled) setChecked(true);
      }
    })();
    return () => { cancelled = true; };
  }, [hydrate, logout, router]);

  return { user, checked };
}

export function Sidebar() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, logout } = useAuth();

  return (
    <aside className="hidden h-screen w-64 shrink-0 flex-col border-r border-border bg-card lg:flex dark:bg-card">
      {/* Brand */}
      <header className="flex items-center gap-3 border-b border-border px-5 py-4">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-lg font-black text-primary-foreground">
          U
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-base font-bold leading-tight text-foreground">UberCole</h1>
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Admin console</p>
        </div>
      </header>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {NAV.map((group) => (
          <div key={group.section}>
            <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              {group.section}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'group flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
                      active
                        ? 'bg-primary/10 font-semibold text-primary'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                    )}
                  >
                    <item.icon size={16} className={active ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground'} />
                    <span className="truncate">{item.label}</span>
                    {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-primary" />}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Account */}
      <footer className="border-t border-border p-3">
        <div className="flex items-center gap-3 rounded-lg px-2 py-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary/15 text-sm font-bold text-secondary">
            {initials(user?.fullName)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-foreground">{user?.fullName ?? 'Administrator'}</p>
            <p className="truncate text-xs text-muted-foreground">{user?.email ?? '—'}</p>
          </div>
          <button
            type="button"
            aria-label="Sign out"
            title="Sign out"
            className="rounded-md p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            onClick={async () => {
              await logout();
              router.replace('/login');
            }}
          >
            <LogOut size={16} />
          </button>
        </div>
      </footer>
    </aside>
  );
}

export function Topbar({ title }: { title: string }) {
  const { user } = useAuth();
  return (
    <header className="sticky top-0 z-20 flex items-center justify-between border-b border-border bg-background/80 px-6 py-3 backdrop-blur">
      <h2 className="text-lg font-semibold text-foreground">{title}</h2>
      <div className="flex items-center gap-3">
        <ThemeToggle className="border-border text-muted-foreground hover:bg-muted dark:border-border dark:text-muted-foreground dark:hover:bg-elevated" />
        <div className="hidden items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-sm text-muted-foreground sm:flex">
          <span className="h-2 w-2 rounded-full bg-secondary" />
          {user?.email ?? '—'}
        </div>
      </div>
    </header>
  );
}
