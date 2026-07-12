import { Card } from '@/components/ui/card';
import { Users, Car, MapPin, DollarSign } from 'lucide-react';

// MVP: hard-coded skeleton. Connects to backend /admin/stats in next iteration.
const KPIS = [
  { label: 'Total Users', value: '12,345', icon: Users, color: 'text-sky-500' },
  { label: 'Active Drivers', value: '1,234', icon: Car, color: 'text-emerald-500' },
  { label: 'Active Trips', value: '156', icon: MapPin, color: 'text-amber-500' },
  { label: 'Revenue Today', value: '$8,432', icon: DollarSign, color: 'text-violet-500' },
];

export default function DashboardPage() {
  return (
    <main className="min-h-screen p-8">
      <header className="mb-8">
        <h1 className="text-3xl font-bold">Dashboard</h1>
        <p className="text-slate-500 mt-1">Real-time platform overview</p>
      </header>

      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {KPIS.map((k) => (
          <Card key={k.label} className="p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-slate-500">{k.label}</p>
                <p className="text-2xl font-bold mt-1">{k.value}</p>
              </div>
              <k.icon className={k.color} size={24} />
            </div>
          </Card>
        ))}
      </section>

      <section className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-6">
          <h2 className="text-lg font-semibold mb-4">Recent Activity</h2>
          <p className="text-slate-500 text-sm">Trip feed will populate from /trips endpoint</p>
        </Card>
        <Card className="p-6">
          <h2 className="text-lg font-semibold mb-4">System Status</h2>
          <p className="text-emerald-600 text-sm">✓ All services operational</p>
        </Card>
      </section>
    </main>
  );
}
