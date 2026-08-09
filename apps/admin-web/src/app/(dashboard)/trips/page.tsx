'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import { api } from '@/lib/api-client';
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Pagination } from '@/components/ui/pagination';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/state-views';
import { TripDetailDrawer, type TripDetail } from '@/components/trip-detail-drawer';

/**
 * Trips list — 1785334944.png (List View). Rows open the read-only detail drawer.
 */

interface TripsListResponse {
  trips: TripDetail[];
  pagination: { page: number; limit: number; total: number; pages: number };
}

const LIMIT = 20;

function statusVariant(status: string): 'neutral' | 'success' | 'danger' | 'warning' | 'info' {
  if (status === 'COMPLETED') return 'success';
  if (['MATCHING', 'MATCHED', 'DRIVER_ARRIVING', 'ARRIVED', 'IN_PROGRESS'].includes(status)) return 'info';
  if (['CANCELLED', 'NO_DRIVER_FOUND'].includes(status)) return 'danger';
  if (status === 'REQUESTED') return 'warning';
  return 'neutral';
}

export default function TripsPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<string>('');
  const [selected, setSelected] = useState<TripDetail | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['trips', page, status],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), limit: String(LIMIT) });
      if (status) qs.set('status', status);
      return api.get<TripsListResponse>(`/api/v1/admin/trips?${qs}`);
    },
  });

  const trips = data?.trips ?? [];

  return (
    <div className="space-y-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Trips</h1>
          <p className="mt-1 text-sm text-slate-500">{data?.pagination.total ?? '—'} total trips</p>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="status-filter" className="text-sm text-slate-500">Status:</label>
          <select
            id="status-filter"
            className="h-10 rounded-md border border-slate-300 bg-white px-3 text-sm dark:border-slate-600 dark:bg-slate-800"
            value={status}
            onChange={(e) => { setStatus(e.target.value); setPage(1); }}
          >
            <option value="">All statuses</option>
            <option value="REQUESTED">Requested</option>
            <option value="MATCHING">Matching</option>
            <option value="MATCHED">Matched</option>
            <option value="DRIVER_ARRIVING">Driver Arriving</option>
            <option value="ARRIVED">Arrived</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>
      </div>

      {error ? (
        <ErrorState title="Failed to load trips" onRetry={() => refetch()} className="rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800" />
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/40">
          {isLoading ? (
            <TableSkeleton rows={8} cols={6} />
          ) : trips.length === 0 ? (
            <EmptyState icon={<MapPin size={26} />} title="No trips found" description="No trips match the current filter." />
          ) : (
            <div className="p-4">
              <Table>
                <THead>
                  <TR>
                    <TH>Trip ID</TH>
                    <TH>Rider</TH>
                    <TH>Driver</TH>
                    <TH>Route</TH>
                    <TH>Status</TH>
                    <TH>Fare</TH>
                    <TH>Created</TH>
                  </TR>
                </THead>
                <TBody>
                  {trips.map((trip) => (
                    <TR key={trip.id} className="cursor-pointer" onClick={() => setSelected(trip)}>
                      <TD className="font-mono text-xs text-slate-500">{trip.id.slice(0, 8)}</TD>
                      <TD>{trip.rider?.fullName ?? '—'}</TD>
                      <TD>{trip.driver?.user?.fullName ?? '—'}</TD>
                      <TD className="max-w-xs truncate text-xs text-slate-500">
                        {trip.pickupAddress} → {trip.destinationAddress}
                      </TD>
                      <TD><Badge variant={statusVariant(trip.status)}>{trip.status.replace(/_/g, ' ')}</Badge></TD>
                      {/* Prisma Decimal serializes to string — wrap in Number() before formatting */}
                      <TD className="font-medium">${Number(trip.fareFinal ?? trip.fareEstimate ?? 0).toFixed(2)}</TD>
                      <TD className="text-xs text-slate-500">{new Date(trip.requestedAt).toLocaleString()}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
              <Pagination page={data!.pagination.page} pages={data!.pagination.pages} onPageChange={setPage} />
            </div>
          )}
        </div>
      )}

      <TripDetailDrawer trip={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
