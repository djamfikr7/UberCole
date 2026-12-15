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
          <div className="py-6 text-center text-sm text-muted-foreground">Loading…</div>
        ) : counts.length === 0 ? (
          <div className="py-6 text-center text-sm text-muted-foreground">No analytics events yet</div>
        ) : (
          <div className="space-y-2">
            {counts.slice(0, 10).map((c) => (
              <div key={c.eventType} className="flex items-center gap-3">
                <span className="w-36 truncate font-mono text-xs text-muted-foreground dark:text-muted-foreground">{c.eventType}</span>
                <div className="h-2 flex-1 rounded-full bg-muted dark:bg-card">
                  <div className="h-2 rounded-full bg-primary" style={{ width: `${(c.count / maxCount) * 100}%` }} />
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
          <div className="py-6 text-center text-sm text-muted-foreground">Loading…</div>
        ) : events.length === 0 ? (
          <div className="py-6 text-center text-sm text-muted-foreground">No events ingested yet</div>
        ) : (
          <ul className="space-y-1.5">
            {events.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 text-xs">
                <span className="font-mono truncate text-muted-foreground dark:text-muted-foreground">{e.eventType}</span>
                <span className="flex items-center gap-2 shrink-0">
                  {e.platform && <Badge variant="neutral">{e.platform}</Badge>}
                  <span className="text-muted-foreground">{new Date(e.createdAt).toLocaleString()}</span>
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
        { label: 'Active Riders', value: fmt(kpi.totalRiders), icon: Users, color: 'text-primary' },
        { label: 'Total Drivers', value: fmt(kpi.totalDrivers), icon: Car, color: 'text-secondary' },
        { label: 'Online Now', value: fmt(kpi.onlineDrivers), icon: Activity, color: 'text-secondary' },
        { label: 'Active Trips', value: fmt(kpi.activeTrips), icon: MapPin, color: 'text-accent' },
        { label: 'Trips Today', value: fmt(kpi.tripsToday), icon: TrendingUp, color: 'text-accent' },
        { label: `Trips (${range})`, value: fmt(kpi.tripsPeriod), icon: TrendingUp, color: 'text-primary' },
        { label: 'Revenue Today', value: fmt$(kpi.revenueToday), icon: DollarSign, color: 'text-purple' },
        { label: `Revenue (${range})`, value: fmt$(kpi.revenuePeriod), icon: DollarSign, color: 'text-purple' },
        { label: 'Avg Rating', value: kpi.avgRating ? `${kpi.avgRating}★` : '—', icon: Star, color: 'text-yellow-500' },
        { label: 'Wallet Balance', value: fmt$(kpi.totalWalletBalance), icon: Wallet, color: 'text-teal-500' },
      ]
    : [];

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Analytics</h1>
          <p className="text-sm text-muted-foreground mt-1">Platform KPIs and breakdowns</p>
        </div>
        <div className="flex gap-2">
          {(['24h', '7d', '30d'] as Range[]).map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`px-3 py-1 text-sm rounded ${range === r ? 'bg-background text-white dark:bg-muted dark:text-foreground' : 'bg-muted text-muted-foreground dark:bg-elevated dark:text-muted-foreground hover:bg-muted dark:hover:bg-elevated'}`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <p className="text-muted-foreground text-sm">Loading analytics...</p>
      ) : !kpi ? (
        <p className="text-muted-foreground text-sm">No data available.</p>
      ) : (
        <>
          {/* KPI Grid */}
          <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            {kpiCards.map((k) => (
              <Card key={k.label} className="p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground">{k.label}</p>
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
                <p className="text-muted-foreground text-sm">No payments yet</p>
              ) : (
                <div className="space-y-2">
                  {breakdowns?.paymentMethods.map((p) => (
                    <div key={p.method} className="flex items-center justify-between text-sm">
                      <Badge variant={p.method === 'CASH' ? 'warning' : 'info'}>{p.method}</Badge>
                      <span className="text-muted-foreground dark:text-muted-foreground">{p.count} trips · {fmt$(p.total)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Vehicle types */}
            <Card className="p-5">
              <h3 className="text-sm font-semibold mb-3">Vehicle Types ({range})</h3>
              {breakdowns?.vehicleTypes.length === 0 ? (
                <p className="text-muted-foreground text-sm">No trips yet</p>
              ) : (
                <div className="space-y-2">
                  {breakdowns?.vehicleTypes.map((v) => (
                    <div key={v.type} className="flex items-center justify-between text-sm">
                      <span className="font-medium">{v.type}</span>
                      <span className="text-muted-foreground dark:text-muted-foreground">{v.count} trips</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Trip statuses */}
            <Card className="p-5">
              <h3 className="text-sm font-semibold mb-3">Trip Statuses ({range})</h3>
              {breakdowns?.tripStatuses.length === 0 ? (
                <p className="text-muted-foreground text-sm">No trips yet</p>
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
                        <span className="text-muted-foreground dark:text-muted-foreground">{t.count}</span>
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
