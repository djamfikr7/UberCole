'use client';

import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/hooks/use-auth';
import { logout } from '@/lib/session';
import { ThemeToggle } from '@ubercole/ui';
import { Banknote, Bell, Car, CreditCard, DollarSign, Flag, FileText, Gift, HandCoins, MapPin, Route, ShieldCheck, Store, Trophy, UserCog, Users, Wallet, Zap, BarChart3 } from 'lucide-react';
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
    ],
  },
];

export function Sidebar() {
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useAuth();
  return (
    <aside className="w-64 bg-background text-foreground flex flex-col h-screen">
      <header className="p-4 border-b border-border">
        <h1 className="font-bold text-lg">UberCole Admin</h1>
        {user && <p className="text-xs text-muted-foreground mt-1">{user.fullName}</p>}
      </header>

      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-4">
        {NAV.map((group) => (
          <div key={group.section}>
            <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{group.section}</p>
            <div className="space-y-1">
              {group.items.map((item) => {
                const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      'flex items-center gap-3 px-3 py-2 rounded text-sm transition-colors',
                      active ? 'bg-primary/15 font-medium text-primary' : 'text-muted-foreground hover:bg-card hover:text-white'
                    )}
                  >
                    <item.icon size={16} />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <footer className="p-3 border-t border-border">
        <button
          className="w-full text-left text-sm text-muted-foreground hover:text-white px-3 py-2 rounded hover:bg-card"
          onClick={async () => { await logout(); router.push('/login'); }}
        >
          Sign out
        </button>
      </footer>
    </aside>
  );
}

export function Topbar({ title }: { title: string }) {
  const { user } = useAuth();
  return (
    <header className="bg-white dark:bg-card border-b border-border dark:border-border px-6 py-3 flex items-center justify-between">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="flex items-center gap-3">
        <ThemeToggle className="border-border text-muted-foreground hover:bg-muted dark:border-border dark:text-muted-foreground dark:hover:bg-elevated" />
        <div className="text-sm text-muted-foreground">{user?.email ?? 'admin@ubercole.test'}</div>
      </div>
    </header>
  );
}
