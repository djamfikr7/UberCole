'use client';
/**
 * DP-007 Trips
 *
 * Two modes selected by the URL:
 *  - /trips          → paginated trip list with status filter and search
 *  - /trips?id=...   → trip detail: manual driver assignment and cancellation
 */
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, ApiError } from '@/lib/api-client';
import { formatFare, statusColor, type ActiveTrip } from '@/lib/types';

const PAGE_SIZE = 20;

/** Non-terminal statuses (mirrors backend ACTIVE_TRIP_STATUSES). */
const ACTIVE_STATUSES = [
  'REQUESTED', 'MATCHING', 'SCHEDULED', 'MATCHED', 'DRIVER_ARRIVING', 'ARRIVED', 'IN_PROGRESS',
];

/** Statuses the dispatcher assign endpoint accepts. */
const ASSIGNABLE_STATUSES = ['REQUESTED', 'MATCHING', 'NO_DRIVER_FOUND'];

const STATUS_OPTIONS = [
  'REQUESTED', 'MATCHING', 'SCHEDULED', 'MATCHED', 'DRIVER_ARRIVING', 'ARRIVED', 'IN_PROGRESS',
  'COMPLETED', 'NO_DRIVER_FOUND', 'CANCELLED_BY_RIDER', 'CANCELLED_BY_DRIVER', 'CANCELLED_BY_SYSTEM',
];

interface TripListItem extends ActiveTrip {
  requestedAt?: string;
  fareFinal?: number | string | null;
  paymentMethod?: string;
}

interface TripDetailData extends TripListItem {
  cancelReason?: string | null;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

interface TripsResponse {
  trips: TripListItem[];
  pagination: Pagination;
}

interface DriverOption {
  id: string;
  status: string;
  user: { fullName: string; phone?: string | null };
  vehicle?: { make: string; model: string; plate: string } | null;
  rating?: number;
  totalTrips?: number;
}

function errorMessage(e: unknown, fallback: string): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error) return e.message;
  return fallback;
}

function labelize(status: string): string {
  return status
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function StatusBadge({ status }: { status: string }) {
  const color = statusColor(status);
  return (
    <span
      className="inline-block whitespace-nowrap rounded px-2 py-0.5 text-[11px] font-semibold"
      style={{ backgroundColor: `${color}22`, color }}
    >
      {labelize(status)}
    </span>
  );
}

export default function TripsPage() {
  return (
    <Suspense
      fallback={
        <div role="status" className="flex h-screen items-center justify-center text-text-tertiary">
          Loading trips…
        </div>
      }
    >
      <TripsContent />
    </Suspense>
  );
}

function TripsContent() {
  const searchParams = useSearchParams();
  const tripId = searchParams.get('id');
  return tripId ? <TripDetail tripId={tripId} /> : <TripList />;
}

// ─── List mode ──────────────────────────────────────────────

function TripList() {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [data, setData] = useState<TripsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchTrips = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
      if (status) qs.set('status', status);
      const res = await api.get<TripsResponse>(`/api/v1/trips?${qs.toString()}`);
      setData(res);
    } catch (e) {
      setError(errorMessage(e, 'Failed to load trips.'));
    } finally {
      setLoading(false);
    }
  }, [page, status]);

  useEffect(() => {
    void fetchTrips();
  }, [fetchTrips]);

  const trips = data?.trips ?? [];
  const pagination = data?.pagination;

  // The backend has no free-text search on /trips, so the box filters the
  // page currently loaded (status/page stay server-driven).
  const filteredTrips = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return trips;
    return trips.filter((trip) =>
      [trip.id, trip.status, trip.rider?.fullName, trip.driver?.user?.fullName, trip.pickupAddress, trip.destinationAddress]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q)),
    );
  }, [trips, search]);

  return (
    <div className="min-h-screen bg-surface-background text-text-primary p-6 pb-24 lg:pb-6">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Trips</h1>
          <p className="mt-1 text-sm text-text-tertiary">
            {pagination ? `${pagination.total} trip${pagination.total === 1 ? '' : 's'} in total` : 'Browse and inspect trips'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label htmlFor="trip-search" className="sr-only">Search trips</label>
            <input
              id="trip-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID, rider, driver, address…"
              className="h-10 w-72 rounded border border-border bg-surface-card px-3 text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="trip-status" className="text-sm text-text-secondary">Status</label>
            <select
              id="trip-status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="h-10 rounded border border-border bg-surface-card px-3 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="">All statuses</option>
              <option value="active">Active (any)</option>
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>{labelize(s)}</option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={() => void fetchTrips()}
            disabled={loading}
            className="h-10 rounded bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-dark disabled:opacity-50"
          >
            Refresh
          </button>
        </div>
      </header>

      {search.trim() && (
        <p className="mb-3 text-xs text-text-tertiary" aria-live="polite">
          {filteredTrips.length} match{filteredTrips.length === 1 ? '' : 'es'} on this page
          {pagination && pagination.pages > 1 ? ` (page ${pagination.page} of ${pagination.pages})` : ''} — use the status filter or page controls to narrow the results.
        </p>
      )}

      <section aria-label="Trips" className="overflow-hidden rounded-lg border border-border bg-surface-card">
        {loading ? (
          <div role="status" aria-live="polite" className="space-y-2 p-6">
            <span className="sr-only">Loading trips…</span>
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded bg-surface-input" />
            ))}
          </div>
        ) : error ? (
          <div role="alert" className="flex flex-col items-center gap-3 p-8 text-center">
            <p className="text-sm text-danger">{error}</p>
            <button
              type="button"
              onClick={() => void fetchTrips()}
              className="rounded border border-border px-3 py-1.5 text-sm text-text-primary transition-colors hover:bg-surface-input"
            >
              Try again
            </button>
          </div>
        ) : filteredTrips.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-text-secondary">No trips found</p>
            <p className="mt-1 text-xs text-text-tertiary">
              {search.trim()
                ? 'No trip on this page matches your search.'
                : status
                  ? 'No trips with this status.'
                  : 'No trips have been requested yet.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Trips, newest first. Open a trip to see its details.</caption>
              <thead className="bg-surface-input/50 text-[11px] uppercase tracking-wide text-text-tertiary">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-semibold">Trip</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">Rider</th>
                  <th scope="col" className="hidden px-4 py-2.5 font-semibold md:table-cell">Driver</th>
                  <th scope="col" className="hidden px-4 py-2.5 font-semibold lg:table-cell">Route</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">Status</th>
                  <th scope="col" className="hidden px-4 py-2.5 font-semibold sm:table-cell">Fare</th>
                  <th scope="col" className="hidden px-4 py-2.5 font-semibold xl:table-cell">Requested</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-semibold">Open</th>
                </tr>
              </thead>
              <tbody>
                {filteredTrips.map((trip) => {
                  const href = `/trips?id=${encodeURIComponent(trip.id)}`;
                  return (
                    <tr
                      key={trip.id}
                      onClick={() => router.push(href)}
                      className="cursor-pointer border-t border-border transition-colors hover:bg-surface-input/60"
                    >
                      <td className="px-4 py-2.5 font-mono text-xs text-text-secondary">
                        <Link
                          href={href}
                          onClick={(e) => e.stopPropagation()}
                          className="rounded text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {trip.id.slice(0, 8)}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5">{trip.rider?.fullName ?? '—'}</td>
                      <td className={`hidden px-4 py-2.5 md:table-cell ${trip.driver?.user?.fullName ? '' : 'text-text-tertiary'}`}>
                        {trip.driver?.user?.fullName ?? 'Unassigned'}
                      </td>
                      <td className="hidden max-w-xs px-4 py-2.5 text-xs text-text-tertiary lg:table-cell">
                        <span className="block truncate">▲ {trip.pickupAddress}</span>
                        <span className="block truncate">▼ {trip.destinationAddress}</span>
                      </td>
                      <td className="px-4 py-2.5"><StatusBadge status={trip.status} /></td>
                      <td className="hidden whitespace-nowrap px-4 py-2.5 sm:table-cell">{formatFare(trip.fareFinal ?? trip.fareEstimate)}</td>
                      <td className="hidden whitespace-nowrap px-4 py-2.5 text-xs text-text-tertiary xl:table-cell">
                        {trip.requestedAt ? new Date(trip.requestedAt).toLocaleString() : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Link
                          href={href}
                          onClick={(e) => e.stopPropagation()}
                          className="whitespace-nowrap rounded text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          View →
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {pagination && pagination.pages > 1 && !loading && !error && (
          <nav aria-label="Trip pages" className="flex items-center justify-between gap-3 border-t border-border px-4 py-3">
            <p className="text-xs text-text-tertiary">
              Page {pagination.page} of {pagination.pages}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                aria-label="Previous page"
                className="rounded border border-border px-3 py-1.5 text-sm transition-colors hover:bg-surface-input disabled:cursor-not-allowed disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => p + 1)}
                disabled={page >= pagination.pages}
                aria-label="Next page"
                className="rounded border border-border px-3 py-1.5 text-sm transition-colors hover:bg-surface-input disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </nav>
        )}
      </section>
    </div>
  );
}

// ─── Detail mode ───────────────────────────────────────────

function TripDetail({ tripId }: { tripId: string }) {
  const [trip, setTrip] = useState<TripDetailData | null>(null);
  const [drivers, setDrivers] = useState<DriverOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [driversLoading, setDriversLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [driversError, setDriversError] = useState<string | null>(null);
  const [assigning, setAssigning] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const loadTrip = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    setError(null);
    try {
      const res = await api.get<{ trip: TripDetailData }>(`/api/v1/dispatch/trips/${tripId}`);
      setTrip(res.trip);
    } catch (e) {
      setError(errorMessage(e, 'Failed to load this trip.'));
    } finally {
      if (!opts?.silent) setLoading(false);
    }
  }, [tripId]);

  const loadDrivers = useCallback(async () => {
    setDriversLoading(true);
    setDriversError(null);
    try {
      const res = await api.get<{ drivers: DriverOption[] }>('/api/v1/dispatch/drivers?status=ONLINE');
      setDrivers(res.drivers ?? []);
    } catch (e) {
      setDriversError(errorMessage(e, 'Failed to load online drivers.'));
    } finally {
      setDriversLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTrip();
    void loadDrivers();
  }, [loadTrip, loadDrivers]);

  const assign = async (driverProfileId: string) => {
    setAssigning(true);
    setActionError(null);
    setActionMessage(null);
    try {
      await api.post('/api/v1/dispatcher/assign', { tripId, driverProfileId });
      setActionMessage('Driver assigned.');
      await loadTrip({ silent: true });
      void loadDrivers();
    } catch (e) {
      setActionError(errorMessage(e, 'Assignment failed.'));
    } finally {
      setAssigning(false);
    }
  };

  const cancelTrip = async () => {
    if (!confirm('Cancel this trip?')) return;
    setCancelling(true);
    setActionError(null);
    setActionMessage(null);
    try {
      await api.post(`/api/v1/dispatch/trips/${tripId}/cancel`);
      setActionMessage('Trip cancelled.');
      await loadTrip({ silent: true });
    } catch (e) {
      setActionError(errorMessage(e, 'Cancel failed — trip may already be closed.'));
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-background text-text-primary p-6 pb-24 lg:pb-6">
      <header className="mb-6">
        <Link href="/trips" className="rounded text-sm text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          ← Back to trips
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">Trip {tripId.slice(0, 8)}</h1>
          {trip && <StatusBadge status={trip.status} />}
        </div>
        <p className="mt-1 font-mono text-xs text-text-tertiary">{tripId}</p>
      </header>

      {loading ? (
        <div role="status" aria-live="polite" className="flex h-64 items-center justify-center text-text-tertiary">
          Loading trip…
        </div>
      ) : error ? (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-lg border border-border bg-surface-card p-8 text-center">
          <p className="text-sm text-danger">{error}</p>
          <button
            type="button"
            onClick={() => void loadTrip()}
            className="rounded border border-border px-3 py-1.5 text-sm transition-colors hover:bg-surface-input"
          >
            Try again
          </button>
        </div>
      ) : !trip ? (
        <div className="rounded-lg border border-border bg-surface-card p-8 text-center text-text-tertiary">
          Trip not found.
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Trip info */}
          <section aria-labelledby="trip-details-heading" className="rounded-lg border border-border bg-surface-card p-6">
            <h2 id="trip-details-heading" className="mb-4 font-semibold">Trip Details</h2>
            <dl className="space-y-3 text-sm">
              <div><dt className="text-text-tertiary">Rider</dt><dd>{trip.rider?.fullName ?? 'Unknown'}{trip.rider?.phone ? ` · ${trip.rider.phone}` : ''}</dd></div>
              <div><dt className="text-text-tertiary">Driver</dt><dd>{trip.driver?.user?.fullName ?? 'Unassigned'}{trip.driver?.user?.phone ? ` · ${trip.driver.user.phone}` : ''}</dd></div>
              <div><dt className="text-text-tertiary">Pickup</dt><dd>{trip.pickupAddress}</dd></div>
              <div><dt className="text-text-tertiary">Destination</dt><dd>{trip.destinationAddress}</dd></div>
              <div><dt className="text-text-tertiary">Vehicle Type</dt><dd>{trip.vehicleType}</dd></div>
              <div><dt className="text-text-tertiary">Fare Estimate</dt><dd>{formatFare(trip.fareEstimate)}</dd></div>
              {trip.paymentMethod && <div><dt className="text-text-tertiary">Payment</dt><dd>{labelize(trip.paymentMethod)}</dd></div>}
              {trip.requestedAt && <div><dt className="text-text-tertiary">Requested</dt><dd>{new Date(trip.requestedAt).toLocaleString()}</dd></div>}
              {trip.cancelReason && <div><dt className="text-text-tertiary">Cancel reason</dt><dd>{trip.cancelReason}</dd></div>}
            </dl>

            {ACTIVE_STATUSES.includes(trip.status) && (
              <button
                type="button"
                onClick={() => void cancelTrip()}
                disabled={cancelling}
                className="mt-6 rounded bg-danger px-4 py-2 text-sm font-medium text-danger-foreground transition-colors hover:opacity-90 disabled:opacity-50"
              >
                {cancelling ? 'Cancelling…' : 'Cancel Trip'}
              </button>
            )}

            {actionError && <p role="alert" className="mt-3 rounded bg-danger/10 px-3 py-2 text-sm text-danger">{actionError}</p>}
            {actionMessage && <p role="status" className="mt-3 rounded bg-secondary/10 px-3 py-2 text-sm text-secondary">{actionMessage}</p>}
          </section>

          {/* Manual assignment */}
          <section aria-labelledby="assign-driver-heading" className="rounded-lg border border-border bg-surface-card p-6">
            <h2 id="assign-driver-heading" className="mb-4 font-semibold">Assign Driver</h2>

            {trip.driverId ? (
              <p className="text-sm text-secondary">Driver already assigned: {trip.driver?.user?.fullName ?? trip.driverId}</p>
            ) : !ASSIGNABLE_STATUSES.includes(trip.status) ? (
              <p className="text-sm text-text-tertiary">
                Assignment is only available for unassigned trips (status {labelize(trip.status)} cannot be manually assigned).
              </p>
            ) : driversLoading ? (
              <p role="status" className="text-sm text-text-tertiary">Loading online drivers…</p>
            ) : driversError ? (
              <div role="alert" className="space-y-2">
                <p className="text-sm text-danger">{driversError}</p>
                <button type="button" onClick={() => void loadDrivers()} className="rounded border border-border px-3 py-1.5 text-sm hover:bg-surface-input">
                  Retry
                </button>
              </div>
            ) : (
              <ul className="max-h-80 space-y-2 overflow-y-auto">
                {drivers.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-3 rounded bg-surface-input p-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{d.user.fullName}</p>
                      <p className="truncate text-xs text-text-tertiary">
                        {d.vehicle ? `${d.vehicle.make} ${d.vehicle.model} · ${d.vehicle.plate}` : 'No vehicle'}
                        {typeof d.rating === 'number' ? ` · ★${d.rating.toFixed(1)}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void assign(d.id)}
                      disabled={assigning}
                      aria-label={`Assign ${d.user.fullName} to this trip`}
                      className="shrink-0 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary-dark disabled:opacity-50"
                    >
                      {assigning ? '…' : 'Assign'}
                    </button>
                  </li>
                ))}
                {drivers.length === 0 && <li className="text-sm text-text-tertiary">No online drivers available.</li>}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
