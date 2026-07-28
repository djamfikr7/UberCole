'use client';

import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/hooks/use-auth';
import { logout } from '@/lib/session';
import { Car, MapPin, Users, DollarSign, Gift, FileText, Wallet, Zap, BarChart3 } from 'lucide-react';

const NAV = [
  { href: '/', label: 'Dashboard', icon: MapPin },
  { href: '/users', label: 'Users', icon: Users },
  { href: '/drivers', label: 'Drivers', icon: Car },
  { href: '/trips', label: 'Trips', icon: MapPin },
  { href: '/wallet-topups', label: 'Wallet Top-Ups', icon: Wallet },
  { href: '/pricing', label: 'Pricing', icon: DollarSign },
  { href: '/surge-zones', label: 'Surge Zones', icon: Zap },
  { href: '/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/promotions', label: 'Promotions', icon: Gift },
  { href: '/audit', label: 'Audit Log', icon: FileText },
];

export function Sidebar() {
  const router = useRouter();
  const { user } = useAuth();
  return (
    <aside className="w-64 bg-slate-900 text-slate-100 flex flex-col h-screen">
      <header className="p-4 border-b border-slate-700">
        <h1 className="font-bold text-lg">UberCole Admin</h1>
        {user && <p className="text-xs text-slate-400 mt-1">{user.fullName}</p>}
      </header>

      <nav className="flex-1 px-2 py-3 space-y-1">
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="flex items-center gap-3 px-3 py-2 rounded hover:bg-slate-800 text-sm"
          >
            <item.icon size={16} />
            {item.label}
          </Link>
        ))}
      </nav>

      <footer className="p-3 border-t border-slate-700">
        <button
          className="w-full text-left text-sm text-slate-400 hover:text-white px-3 py-2 rounded hover:bg-slate-800"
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
    <header className="bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 px-6 py-3 flex items-center justify-between">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="text-sm text-slate-500">{user?.email ?? 'admin@ubercole.test'}</div>
    </header>
  );
}
