'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import { Users, Car, TrendingUp, DollarSign, Radio, CheckCircle2, ArrowUpRight } from 'lucide-react';
import { api } from '@/lib/api-client';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { StatCard } from '@/components/ui/stat-card';
import { Pagination } from '@/components/ui/pagination';
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table';
import { ErrorState, TableSkeleton, EmptyState } from '@/components/ui/state-views';

/**
 * Admin Dashboard — design/mockups/screen-templates/1785327741.png
 * KPI cards, Weekly Trip Trends chart, Recent Trips table with pagination.
 */

interface AdminStats {
  totalUsers: number;
  totalDrivers: number;
  driversOnline?: number;
  activeTrips: number;
  tripsToday: number;
  revenueToday: number;
}

interface DailyPoint {
  date: string;
  label: string;
  trips: number;
  revenue: number;
}

interface AnalyticsResponse {
  dailySeries: DailyPoint[];
}

interface TripRow {
  id: string;
  status: string;
  requestedAt: string;
  fareEstimate: string; // Prisma Decimal serializes to string
  fareFinal: string | null;
  rider?: { fullName: string } | null;
  driver?: { user?: { fullName: string } | null } | null;
}

interface TripsResponse {
  trips: TripRow[];
  pagination: { page: number; limit: number; total: number; pages: number };
}

const TRIPS_PER_PAGE = 8;
const CHART_SIGNAL = '#FB2576';

function formatNumber(n: number): string {
  return n.toLocaleString('en-US');
}

function formatCurrency(n: number): string {
  return n.toLocaleString('en-US', { style: 'currency', currency: 'DZD', maximumFractionDigits: 0 });
}

function fareOf(t: TripRow): string {
  return `${Number(t.fareFinal ?? t.fareEstimate ?? 0).toFixed(2)} DZD`;
}

function statusVariant(status: string): 'success' | 'info' | 'danger' | 'warning' | 'neutral' {
  if (status === 'COMPLETED') return 'success';
  if (['MATCHING', 'MATCHED', 'DRIVER_ARRIVING', 'ARRIVED', 'IN_PROGRESS'].includes(status)) return 'info';
  if (status.startsWith('CANCELLED') || status === 'NO_DRIVER_FOUND') return 'danger';
  return 'neutral';
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function DashboardPage() {
  const [tripsPage, setTripsPage] = useState(1);

  const stats = useQuery({
    queryKey: ['admin-stats'],
    queryFn: () => api.get<AdminStats>('/api/v1/admin/stats'),
    refetchInterval: 30_000,
  });

  const analytics = useQuery({
    queryKey: ['admin-analytics', '7d'],
    queryFn: () => api.get<AnalyticsResponse>('/api/v1/admin/analytics?range=7d'),
    refetchInterval: 60_000,
  });

  const trips = useQuery({
    queryKey: ['admin-recent-trips', tripsPage],
    queryFn: () => api.get<TripsResponse>(`/api/v1/admin/trips?page=${tripsPage}&limit=${TRIPS_PER_PAGE}`),
    refetchInterval: 30_000,
  });

  const s = stats.data;
  const series = analytics.data?.dailySeries ?? [];

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-6 p-6">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">Overview</p>
          <h1 className="mt-1 text-2xl font-bold text-foreground">Platform dashboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Live view of riders, drivers, trips and money across UberCole.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-secondary opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-secondary" />
          </span>
          Auto-refreshing every 30 s
        </div>
      </header>

      {stats.error && (
        <ErrorState
          title="Failed to load platform stats"
          description="The backend may be unreachable."
          onRetry={() => stats.refetch()}
          className="rounded-lg border border-border bg-card py-8"
        />
      )}

      {/* KPI cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Active Riders" value={s ? formatNumber(s.totalUsers) : '—'} icon={Users} iconClass="bg-primary/10 text-primary" loading={stats.isLoading} />
        <StatCard label="Total Drivers" value={s ? formatNumber(s.totalDrivers) : '—'} icon={Car} iconClass="bg-secondary/10 text-secondary" loading={stats.isLoading} />
        <StatCard label="Drivers Online" value={s ? formatNumber(s.driversOnline ?? 0) : '—'} icon={Radio} iconClass="bg-secondary/10 text-secondary" loading={stats.isLoading} />
        <StatCard label="Live Trips" value={s ? formatNumber(s.activeTrips) : '—'} icon={TrendingUp} iconClass="bg-accent/15 text-accent" loading={stats.isLoading} />
        <StatCard label="Completed Today" value={s ? formatNumber(s.tripsToday) : '—'} icon={CheckCircle2} iconClass="bg-accent/15 text-accent" loading={stats.isLoading} />
        <StatCard label="Revenue Today" value={s ? formatCurrency(s.revenueToday) : '—'} icon={DollarSign} iconClass="bg-purple/10 text-purple" loading={stats.isLoading} />
      </section>

      {/* Weekly Trip Trends */}
      <Card className="overflow-hidden p-0">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-foreground">Weekly trip trends</h2>
            <p className="text-xs text-muted-foreground">Completed requests over the last 7 days</p>
          </div>
          <span className="flex items-center gap-1 rounded-full bg-secondary/10 px-2.5 py-1 text-xs font-medium text-secondary">
            <ArrowUpRight size={12} /> 7 days
          </span>
        </div>
        <div className="p-5">
          {analytics.isLoading ? (
            <div className="space-y-2 py-6">
              <div className="h-40 animate-pulse rounded-md bg-muted dark:bg-elevated/50" />
            </div>
          ) : series.length === 0 ? (
            <EmptyState title="No trip data yet" description="Trips will appear here once riders start booking." className="py-8" />
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={series} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="tripsFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={CHART_SIGNAL} stopOpacity={0.35} />
                      <stop offset="100%" stopColor={CHART_SIGNAL} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-border" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} stroke="currentColor" className="text-muted-foreground" axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12 }} stroke="currentColor" className="text-muted-foreground" axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{ borderRadius: 10, border: '1px solid rgb(var(--border))', fontSize: 13, background: 'rgb(var(--card))', color: 'rgb(var(--card-foreground))' }}
                    formatter={(value: number, name: string) => [value, name === 'trips' ? 'Trips' : name]}
                  />
                  <Area type="monotone" dataKey="trips" stroke={CHART_SIGNAL} strokeWidth={2.5} fill="url(#tripsFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </Card>

      {/* Recent Trips */}
      <Card className="overflow-hidden p-0">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-foreground">Recent trips</h2>
            <p className="text-xs text-muted-foreground">Newest requests first</p>
          </div>
          <span className="text-xs text-muted-foreground">
            {trips.data ? `${trips.data.pagination.total} total` : ''}
          </span>
        </div>

        <div className="p-5">
          {trips.isLoading ? (
            <TableSkeleton rows={6} cols={6} />
          ) : trips.error ? (
            <ErrorState title="Failed to load trips" onRetry={() => trips.refetch()} className="py-8" />
          ) : !trips.data || trips.data.trips.length === 0 ? (
            <EmptyState title="No trips yet" description="Trip history will appear here." className="py-8" />
          ) : (
            <>
              <Table>
                <THead>
                  <TR>
                    <TH>Trip ID</TH>
                    <TH>Rider</TH>
                    <TH>Driver</TH>
                    <TH>Status</TH>
                    <TH>Fare</TH>
                    <TH>Date</TH>
                  </TR>
                </THead>
                <TBody>
                  {trips.data.trips.map((t) => (
                    <TR key={t.id}>
                      <TD className="font-mono text-xs text-muted-foreground">{t.id.slice(0, 8)}</TD>
                      <TD>{t.rider?.fullName ?? '—'}</TD>
                      <TD>{t.driver?.user?.fullName ?? '—'}</TD>
                      <TD>
                        <Badge variant={statusVariant(t.status)}>{t.status.replace(/_/g, ' ').toLowerCase()}</Badge>
                      </TD>
                      <TD className="font-medium">{fareOf(t)}</TD>
                      <TD className="text-muted-foreground">{formatDate(t.requestedAt)}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
              <Pagination
                page={trips.data.pagination.page}
                pages={trips.data.pagination.pages}
                onPageChange={setTripsPage}
              />
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
