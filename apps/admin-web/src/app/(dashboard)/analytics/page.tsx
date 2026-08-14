'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { Card } from '@/components/ui/card';
import { Badge, type Variant } from '@/components/ui/badge';
import { Users, Car, MapPin, DollarSign, Star, Wallet, TrendingUp, Activity } from 'lucide-react';

interface AnalyticsResponse {
  kpi: {
    totalRiders: number;
    totalDrivers: number;
    onlineDrivers: number;
    activeTrips: number;
    tripsToday: number;
    tripsPeriod: number;
    revenueToday: number;
    revenuePeriod: number;
    avgRating: number | null;
    totalWalletBalance: number;
  };
  breakdowns: {
    paymentMethods: { method: string; count: number; total: number }[];
    vehicleTypes: { type: string; count: number }[];
    tripStatuses: { status: string; count: number }[];
  };
  range: string;
}

type Range = '24h' | '7d' | '30d';

function fmt(n: number) { return n.toLocaleString('en-US'); }
function fmt$(n: number) { return n.toLocaleString('en-US', { style: 'currency', currency: 'DZD' }); }

interface EventCount { eventType: string; count: number }
interface AnalyticsEventRow {
  id: string;
  eventType: string;
  eventData: Record<string, unknown> | null;
  platform: string | null;
  userId: string | null;
  createdAt: string;
}
interface EventsResponse {
  events: AnalyticsEventRow[];
  pagination: { page: number; limit: number; total: number; pages: number };
  counts: EventCount[];
}

/** G3: ingested analytics events (server-side + client ingest) */
function EventsPanel() {
  const { data, isLoading } = useQuery({
    queryKey: ['analytics-events'],
    queryFn: () => api.get<EventsResponse>('/api/v1/admin/analytics/events?limit=12'),
    refetchInterval: 60_000,
  });
  const counts = data?.counts ?? [];
  const events = data?.events ?? [];
  const maxCount = Math.max(1, ...counts.map((c) => c.count));

  return (
    <section className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-4">
      <Card className="p-5">
        <h3 className="mb-3 text-sm font-semibold flex items-center gap-2"><Activity size={15} /> Events by type (G3)</h3>
        {isLoading ? (
          <div className="py-6 text-center text-sm text-slate-400">Loading…</div>
        ) : counts.length === 0 ? (
          <div className="py-6 text-center text-sm text-slate-400">No analytics events yet</div>
        ) : (
          <div className="space-y-2">
            {counts.slice(0, 10).map((c) => (
              <div key={c.eventType} className="flex items-center gap-3">
                <span className="w-36 truncate font-mono text-xs text-slate-600 dark:text-slate-300">{c.eventType}</span>
                <div className="h-2 flex-1 rounded-full bg-slate-100 dark:bg-slate-800">
                  <div className="h-2 rounded-full bg-sky-500" style={{ width: `${(c.count / maxCount) * 100}%` }} />
                </div>
                <span className="w-10 text-right text-xs font-medium">{fmt(c.count)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
      <Card className="p-5">
        <h3 className="mb-3 text-sm font-semibold flex items-center gap-2"><TrendingUp size={15} /> Recent events</h3>
        {isLoading ? (
          <div className="py-6 text-center text-sm text-slate-400">Loading…</div>
        ) : events.length === 0 ? (
          <div className="py-6 text-center text-sm text-slate-400">No events ingested yet</div>
        ) : (
          <ul className="space-y-1.5">
            {events.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 text-xs">
                <span className="font-mono truncate text-slate-600 dark:text-slate-300">{e.eventType}</span>
                <span className="flex items-center gap-2 shrink-0">
                  {e.platform && <Badge variant="neutral">{e.platform}</Badge>}
                  <span className="text-slate-400">{new Date(e.createdAt).toLocaleString()}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </section>
  );
}

export default function AnalyticsPage() {
  const [range, setRange] = useState<Range>('7d');

  const { data, isLoading } = useQuery({
    queryKey: ['analytics', range],
    queryFn: () => api.get<AnalyticsResponse>(`/api/v1/admin/analytics?range=${range}`),
    refetchInterval: 60_000,
  });

  const kpi = data?.kpi;
  const breakdowns = data?.breakdowns;

  const kpiCards = kpi
    ? [
        { label: 'Active Riders', value: fmt(kpi.totalRiders), icon: Users, color: 'text-sky-500' },
        { label: 'Total Drivers', value: fmt(kpi.totalDrivers), icon: Car, color: 'text-emerald-500' },
        { label: 'Online Now', value: fmt(kpi.onlineDrivers), icon: Activity, color: 'text-green-500' },
        { label: 'Active Trips', value: fmt(kpi.activeTrips), icon: MapPin, color: 'text-amber-500' },
        { label: 'Trips Today', value: fmt(kpi.tripsToday), icon: TrendingUp, color: 'text-orange-500' },
        { label: `Trips (${range})`, value: fmt(kpi.tripsPeriod), icon: TrendingUp, color: 'text-blue-500' },
        { label: 'Revenue Today', value: fmt$(kpi.revenueToday), icon: DollarSign, color: 'text-violet-500' },
        { label: `Revenue (${range})`, value: fmt$(kpi.revenuePeriod), icon: DollarSign, color: 'text-purple-500' },
        { label: 'Avg Rating', value: kpi.avgRating ? `${kpi.avgRating}★` : '—', icon: Star, color: 'text-yellow-500' },
        { label: 'Wallet Balance', value: fmt$(kpi.totalWalletBalance), icon: Wallet, color: 'text-teal-500' },
      ]
    : [];

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Analytics</h1>
          <p className="text-sm text-slate-500 mt-1">Platform KPIs and breakdowns</p>
        </div>
        <div className="flex gap-2">
          {(['24h', '7d', '30d'] as Range[]).map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`px-3 py-1 text-sm rounded ${range === r ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600'}`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <p className="text-slate-500 text-sm">Loading analytics...</p>
      ) : !kpi ? (
        <p className="text-slate-500 text-sm">No data available.</p>
      ) : (
        <>
          {/* KPI Grid */}
          <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            {kpiCards.map((k) => (
              <Card key={k.label} className="p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-xs text-slate-500">{k.label}</p>
                    <p className="text-xl font-bold mt-1">{k.value}</p>
                  </div>
                  <k.icon className={k.color} size={20} />
                </div>
              </Card>
            ))}
          </section>

          {/* Breakdowns */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Payment methods */}
            <Card className="p-5">
              <h3 className="text-sm font-semibold mb-3">Payment Methods</h3>
              {breakdowns?.paymentMethods.length === 0 ? (
                <p className="text-slate-400 text-sm">No payments yet</p>
              ) : (
                <div className="space-y-2">
                  {breakdowns?.paymentMethods.map((p) => (
                    <div key={p.method} className="flex items-center justify-between text-sm">
                      <Badge variant={p.method === 'CASH' ? 'warning' : 'info'}>{p.method}</Badge>
                      <span className="text-slate-600 dark:text-slate-300">{p.count} trips · {fmt$(p.total)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Vehicle types */}
            <Card className="p-5">
              <h3 className="text-sm font-semibold mb-3">Vehicle Types ({range})</h3>
              {breakdowns?.vehicleTypes.length === 0 ? (
                <p className="text-slate-400 text-sm">No trips yet</p>
              ) : (
                <div className="space-y-2">
                  {breakdowns?.vehicleTypes.map((v) => (
                    <div key={v.type} className="flex items-center justify-between text-sm">
                      <span className="font-medium">{v.type}</span>
                      <span className="text-slate-600 dark:text-slate-300">{v.count} trips</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Trip statuses */}
            <Card className="p-5">
              <h3 className="text-sm font-semibold mb-3">Trip Statuses ({range})</h3>
              {breakdowns?.tripStatuses.length === 0 ? (
                <p className="text-slate-400 text-sm">No trips yet</p>
              ) : (
                <div className="space-y-2">
                  {breakdowns?.tripStatuses.map((t) => {
                    const variant: Variant = t.status === 'COMPLETED' ? 'success'
                      : t.status === 'CANCELLED' ? 'danger'
                      : t.status === 'NO_DRIVER_FOUND' ? 'danger'
                      : 'neutral';
                    return (
                      <div key={t.status} className="flex items-center justify-between text-sm">
                        <Badge variant={variant}>{t.status}</Badge>
                        <span className="text-slate-600 dark:text-slate-300">{t.count}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </section>
        </>
      )}

      {/* G3: analytics events — ingested server/client events with type counts */}
      <EventsPanel />
    </div>
  );
}
