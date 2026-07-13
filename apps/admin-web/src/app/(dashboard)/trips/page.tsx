'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface Trip {
  id: string;
  status: string;
  rider: { id: string; fullName: string };
  driver: { id: string; fullName: string } | null;
  pickupAddress: string;
  destinationAddress: string;
  fareEstimate: number;
  distanceMeters: number | null;
  requestedAt: string;
  completedAt: string | null;
  paymentMethod?: string;
  payment?: { amount: number; status: string; method: string };
}

interface TripsListResponse {
  trips: Trip[];
  pagination: { page: number; limit: number; total: number; pages: number };
}

function statusVariant(status: string): 'neutral' | 'success' | 'danger' | 'warning' | 'info' {
  switch (status) {
    case 'COMPLETED':
      return 'success';
    case 'CANCELLED':
      return 'danger';
    case 'REQUESTED':
      return 'warning';
    case 'ACCEPTED':
    case 'EN_ROUTE':
      return 'info';
    case 'IN_PROGRESS':
      return 'neutral';
    default:
      return 'neutral';
  }
}

function formatCurrency(n: number): string {
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

function formatDistance(km: number | null): string {
  if (km === null) return '—';
  return `${km.toFixed(1)} km`;
}

export default function TripsPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<string>('');
  const limit = 20;

  const { data, isLoading, error, isFetching } = useQuery({
    queryKey: ['trips', page, limit, status],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (status) qs.set('status', status);
      return api.get<TripsListResponse>(`/api/v1/admin/trips?${qs}`);
    },
  });

  const trips = data?.trips ?? [];
  const pagination = data?.pagination;
  const totalPages = pagination?.pages ?? 1;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold">Trips</h1>
        <div className="flex gap-2 items-center">
          <label htmlFor="status-filter" className="text-sm text-slate-500">Status:</label>
          <select
            id="status-filter"
            className="h-10 px-3 rounded-md border border-slate-300 bg-white text-sm"
            value={status}
            onChange={(e) => { setStatus(e.target.value); setPage(1); }}
          >
            <option value="">All statuses</option>
            <option value="REQUESTED">Requested</option>
            <option value="ACCEPTED">Accepted</option>
            <option value="EN_ROUTE">En Route</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>
      </div>

      {error && (
        <p className="text-red-600 mb-4">Failed to load trips.</p>
      )}

      <Table>
        <THead>
          <TR>
            <TH>Trip ID</TH>
            <TH>Rider</TH>
            <TH>Driver</TH>
            <TH>Route</TH>
            <TH>Status</TH>
            <TH>Fare</TH>
            <TH>Distance</TH>
            <TH>Created</TH>
          </TR>
        </THead>
        <TBody>
          {isLoading && (
            <TR>
              <TD className="text-center py-8 text-slate-500">Loading…</TD>
              <TD></TD><TD></TD><TD></TD><TD></TD><TD></TD><TD></TD><TD></TD>
            </TR>
          )}
          {!isLoading && trips.length === 0 && (
            <TR>
              <TD className="text-center py-8 text-slate-500">No trips found</TD>
              <TD></TD><TD></TD><TD></TD><TD></TD><TD></TD><TD></TD><TD></TD>
            </TR>
          )}
          {trips.map((trip) => (
            <TR key={trip.id}>
              <TD className="font-mono text-xs text-slate-500">{trip.id.slice(0, 8)}</TD>
              <TD>{trip.rider?.fullName ?? '—'}</TD>
              <TD>{trip.driver?.fullName ?? '—'}</TD>
              <TD className="text-slate-500 text-xs max-w-xs truncate">
                {trip.pickupAddress} → {trip.destinationAddress}
              </TD>
              <TD><Badge variant={statusVariant(trip.status)}>{trip.status}</Badge></TD>
              <TD className="font-medium">{formatCurrency(trip.fareEstimate)}</TD>
              <TD className="text-slate-500">{formatDistance(trip.distanceMeters)}</TD>
              <TD className="text-slate-500 text-xs">{new Date(trip.requestedAt).toLocaleString()}</TD>
            </TR>
          ))}
        </TBody>
      </Table>

      <footer className="mt-4 flex items-center justify-between text-sm text-slate-500">
        <span>Total: {pagination?.total ?? 0}{isFetching ? ' (updating…)' : ''}</span>
        <div className="flex gap-2 items-center">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</Button>
          <span>Page {page} of {totalPages}</span>
          <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      </footer>
    </div>
  );
}
