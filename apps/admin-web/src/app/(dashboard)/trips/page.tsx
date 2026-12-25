'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import { api } from '@/lib/api-client';
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/overlay';
import { Pagination } from '@/components/ui/pagination';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/state-views';
import { useToast } from '@/components/ui/toast';
import { TripDetailDrawer, type TripDetail } from '@/components/trip-detail-drawer';

/**
 * Trips list — 1785334944.png (List View). Rows open the read-only detail drawer.
 */

interface TripsListResponse {
  trips: TripDetail[];
  pagination: { page: number; limit: number; total: number; pages: number };
}

const LIMIT = 20;

/** Statuses where an admin may force-assign a driver (manual dispatch override). */
const ASSIGNABLE = ['REQUESTED', 'MATCHING', 'NO_DRIVER_FOUND'];
/** Statuses where an admin may force-cancel (mirrors the dispatch override guard). */
const CANCELLABLE = ['REQUESTED', 'MATCHING', 'SCHEDULED', 'MATCHED', 'DRIVER_ARRIVING', 'ARRIVED', 'IN_PROGRESS'];

interface FleetDriver {
  id: string;
  userId?: string;
  status: string;
  user: { id?: string; fullName: string; phone: string | null };
  vehicle: { make: string; model: string; plate: string } | null;
  rating: number;
  totalTrips: number;
}

function statusVariant(status: string): 'neutral' | 'success' | 'danger' | 'warning' | 'info' {
  if (status === 'COMPLETED') return 'success';
  if (['MATCHING', 'MATCHED', 'DRIVER_ARRIVING', 'ARRIVED', 'IN_PROGRESS'].includes(status)) return 'info';
  if (status.startsWith('CANCELLED') || status === 'NO_DRIVER_FOUND') return 'danger';
  if (status === 'REQUESTED') return 'warning';
  return 'neutral';
}

export default function TripsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<string>('');
  const [selected, setSelected] = useState<TripDetail | null>(null);
  const [assigning, setAssigning] = useState<TripDetail | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['trips', page, status],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), limit: String(LIMIT) });
      if (status) qs.set('status', status);
      return api.get<TripsListResponse>(`/api/v1/admin/trips?${qs}`);
    },
  });

  // Online fleet for the assign modal (ADMIN-allowed); /admin/drivers includes
  // userId, which /dispatch/trips/:id/assign requires (it queries by userId).
  const { data: fleet } = useQuery({
    queryKey: ['admin-drivers-for-assign'],
    queryFn: () => api.get<{ drivers: FleetDriver[] }>('/api/v1/admin/drivers?status=ONLINE&limit=100'),
  });

  const assignDriver = useMutation({
    mutationFn: ({ tripId, driverId }: { tripId: string; driverId: string }) =>
      api.post(`/api/v1/dispatch/trips/${tripId}/assign`, { driverId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['trips'] });
      setAssigning(null);
      toast('Driver assigned — trip matched');
    },
    onError: (e) => toast(e instanceof Error ? e.message : 'Assignment failed', 'error'),
  });

  const cancelTrip = useMutation({
    mutationFn: (tripId: string) => api.post(`/api/v1/dispatch/trips/${tripId}/cancel`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['trips'] });
      toast('Trip cancelled (dispatch override)');
    },
    onError: () => toast('Cancel failed', 'error'),
  });

  const trips = data?.trips ?? [];
  const onlineDrivers = (fleet?.drivers ?? [])
    .filter((d) => d.status === 'ONLINE')
    .map((d) => ({
      // DriverProfile.userId is the identifier /dispatch/trips/:id/assign expects.
      ...d,
      userId: d.userId ?? d.user?.id,
    }))
    .filter((d): d is FleetDriver & { userId: string } => typeof d.userId === 'string' && d.userId.length > 0);

  return (
    <div className="space-y-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Trips</h1>
          <p className="mt-1 text-sm text-muted-foreground">{data?.pagination.total ?? '—'} total trips</p>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="status-filter" className="text-sm text-muted-foreground">Status:</label>
          <select
            id="status-filter"
            className="h-10 rounded-md border border-border bg-white px-3 text-sm dark:border-border dark:bg-card"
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
            <option value="SCHEDULED">Scheduled</option>
            <option value="NO_DRIVER_FOUND">No driver found</option>
            <option value="CANCELLED_BY_RIDER">Cancelled by rider</option>
            <option value="CANCELLED_BY_DRIVER">Cancelled by driver</option>
            <option value="CANCELLED_BY_SYSTEM">Cancelled by system</option>
          </select>
        </div>
      </div>

      {error ? (
        <ErrorState title="Failed to load trips" onRetry={() => refetch()} className="rounded-lg border border-border bg-white dark:border-border dark:bg-card" />
      ) : (
        <div className="rounded-lg border border-border bg-white dark:border-border dark:bg-card/40">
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
                    <TH>Actions</TH>
                  </TR>
                </THead>
                <TBody>
                  {trips.map((trip) => (
                    <TR key={trip.id} className="cursor-pointer" onClick={() => setSelected(trip)}>
                      <TD className="font-mono text-xs text-muted-foreground">{trip.id.slice(0, 8)}</TD>
                      <TD>{trip.rider?.fullName ?? '—'}</TD>
                      <TD>{trip.driver?.user?.fullName ?? '—'}</TD>
                      <TD className="max-w-xs truncate text-xs text-muted-foreground">
                        {trip.pickupAddress} → {trip.destinationAddress}
                      </TD>
                      <TD><Badge variant={statusVariant(trip.status)}>{trip.status.replace(/_/g, ' ')}</Badge></TD>
                      {/* Prisma Decimal serializes to string — wrap in Number() before formatting */}
                      <TD className="font-medium">{Number(trip.fareFinal ?? trip.fareEstimate ?? 0).toFixed(2)} DZD</TD>
                      <TD className="text-xs text-muted-foreground">{new Date(trip.requestedAt).toLocaleString()}</TD>
                      <TD>
                        <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                          {ASSIGNABLE.includes(trip.status) && (
                            <button onClick={() => setAssigning(trip)} className="text-primary text-xs underline">Assign</button>
                          )}
                          {CANCELLABLE.includes(trip.status) && (
                            <button
                              onClick={() => { if (confirm('Force-cancel this trip?')) cancelTrip.mutate(trip.id); }}
                              className="text-danger text-xs underline"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
              <Pagination page={data?.pagination.page ?? 1} pages={data?.pagination.pages ?? 1} onPageChange={setPage} />
            </div>
          )}
        </div>
      )}

      <TripDetailDrawer trip={selected} onClose={() => setSelected(null)} />

      {/* Manual dispatch override — assign a specific online driver to an unmatched trip */}
      <Modal
        open={!!assigning}
        onClose={() => setAssigning(null)}
        title={`Assign driver — ${assigning?.rider?.fullName ?? 'trip'}`}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setAssigning(null)}>Cancel</Button>
            <Button size="sm" disabled={!assigning || assignDriver.isPending} onClick={() => {
              const sel = document.querySelector<HTMLSelectElement>('#dispatch-driver-select');
              if (sel?.value && assigning) assignDriver.mutate({ tripId: assigning.id, driverId: sel.value });
            }}>
              Assign driver
            </Button>
          </>
        }
      >
        {onlineDrivers.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No online drivers available right now.</p>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Pick an online driver to force-match this {assigning?.status.replace(/_/g, ' ').toLowerCase()} trip.
            </p>
            <select
              id="dispatch-driver-select"
              className="h-10 w-full rounded-md border border-border bg-white px-3 text-sm dark:border-border dark:bg-card"
              defaultValue={onlineDrivers[0]?.userId}
            >
              {onlineDrivers.map((d) => (
                <option key={d.id} value={d.userId}>
                  {d.user.fullName} · {d.vehicle ? `${d.vehicle.make} ${d.vehicle.model} (${d.vehicle.plate})` : 'no vehicle'} · ★{d.rating.toFixed(1)} · {d.totalTrips} trips
                </option>
              ))}
            </select>
          </div>
        )}
      </Modal>
    </div>
  );
}
