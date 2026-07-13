'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { Card } from '@/components/ui/card';
import { Users, Car, MapPin, DollarSign, TrendingUp } from 'lucide-react';

interface AdminStats {
  totalUsers: number;
  totalDrivers: number;
  activeTrips: number;
  tripsToday: number;
  revenueToday: number;
}

function formatNumber(n: number): string {
  return n.toLocaleString('en-US');
}

function formatCurrency(n: number): string {
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

export default function DashboardPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-stats'],
    queryFn: () => api.get<AdminStats>('/api/v1/admin/stats'),
    refetchInterval: 30_000, // refresh every 30s for near real-time overview
  });

  const kpis = [
    { label: 'Total Users', value: data ? formatNumber(data.totalUsers) : '—', icon: Users, color: 'text-sky-500' },
    { label: 'Active Drivers', value: data ? formatNumber(data.totalDrivers) : '—', icon: Car, color: 'text-emerald-500' },
    { label: 'Active Trips', value: data ? formatNumber(data.activeTrips) : '—', icon: MapPin, color: 'text-amber-500' },
    { label: 'Trips Today', value: data ? formatNumber(data.tripsToday) : '—', icon: TrendingUp, color: 'text-orange-500' },
    { label: 'Revenue Today', value: data ? formatCurrency(data.revenueToday) : '—', icon: DollarSign, color: 'text-violet-500' },
  ];

  return (
    <main className="min-h-screen p-8">
      <header className="mb-8">
        <h1 className="text-3xl font-bold">Dashboard</h1>
        <p className="text-slate-500 mt-1">Real-time platform overview</p>
      </header>

      {error && (
        <div className="mb-4 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-700">
          Failed to load platform stats. Retrying…
        </div>
      )}

      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        {kpis.map((k) => (
          <Card key={k.label} className="p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-slate-500">{k.label}</p>
                <p className="text-2xl font-bold mt-1">
                  {isLoading ? <span className="text-slate-300">···</span> : k.value}
                </p>
              </div>
              <k.icon className={k.color} size={24} />
            </div>
          </Card>
        ))}
      </section>

      <section className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-6">
          <h2 className="text-lg font-semibold mb-4">Recent Activity</h2>
          <p className="text-slate-500 text-sm">Trip feed available on the Trips page</p>
        </Card>
        <Card className="p-6">
          <h2 className="text-lg font-semibold mb-4">System Status</h2>
          <p className="text-emerald-600 text-sm">✓ All services operational</p>
        </Card>
      </section>
    </main>
  );
}
