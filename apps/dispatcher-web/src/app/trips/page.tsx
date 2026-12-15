'use client';
/**
 * DP-007 Trip Detail / Manual Assignment
 * View trip details, manually assign a driver, cancel trip.
 */
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api-client';
import { statusColor, formatFare, type ActiveTrip } from '@/lib/types';

interface DriverOption {
  id: string;
  user: { fullName: string };
  status: string;
  distanceKm?: number;
}

export default function TripDetailPage() {
  const params = useSearchParams();
  const tripId = params.get('id');
  const [trip, setTrip] = useState<ActiveTrip | null>(null);
  const [drivers, setDrivers] = useState<DriverOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [assigning, setAssigning] = useState(false);

  const fetchTrip = useCallback(async () => {
    if (!tripId) return;
    try {
      const res = await api.get<{ trip: ActiveTrip }>(`/api/v1/dispatch/trips/${tripId}`);
      setTrip(res.trip);
    } catch { /* */ } finally {
      setLoading(false);
    }
  }, [tripId]);

  const fetchDrivers = useCallback(async () => {
    try {
      const res = await api.get<{ drivers: DriverOption[] }>('/api/v1/dispatch/drivers?status=ONLINE');
      setDrivers(res.drivers ?? []);
    } catch { /* */ }
  }, []);

  useEffect(() => { fetchTrip(); fetchDrivers(); }, [fetchTrip, fetchDrivers]);

  const [actionError, setActionError] = useState<string | null>(null);

  const assign = async (driverId: string) => {
    if (!tripId) return;
    setAssigning(true);
    setActionError(null);
    try {
      await api.post(`/api/v1/dispatch/trips/${tripId}/assign`, { driverId });
      fetchTrip();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Assignment failed');
    } finally {
      setAssigning(false);
    }
  };

  const cancelTrip = async () => {
    if (!tripId || !confirm('Cancel this trip?')) return;
    setActionError(null);
    try {
      await api.post(`/api/v1/dispatch/trips/${tripId}/cancel`);
      fetchTrip();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Cancel failed — trip may already be closed');
    }
  };

  if (!tripId) return <div className="flex items-center justify-center h-screen text-text-tertiary">No trip selected.</div>;
  if (loading) return <div className="flex items-center justify-center h-screen text-text-tertiary">Loading trip...</div>;
  if (!trip) return <div className="flex items-center justify-center h-screen text-text-tertiary">Trip not found.</div>;

  return (
    <div className="min-h-screen bg-surface-background text-text-primary p-6">
      <header className="mb-6">
        <a href="/" className="text-primary dark:text-primary text-sm hover:underline">← Back to dashboard</a>
        <h1 className="text-2xl font-bold mt-2">Trip {trip.id.slice(0, 8)}</h1>
        <span className="inline-block mt-1 px-2 py-0.5 rounded text-xs font-bold" style={{ backgroundColor: statusColor(trip.status) + '33', color: statusColor(trip.status) }}>
          {trip.status}
        </span>
      </header>

      <div className="grid grid-cols-2 gap-8">
        {/* Trip info */}
        <div className="bg-surface-card rounded-lg border border-border p-6">
          <h2 className="font-semibold mb-4">Trip Details</h2>
          <dl className="space-y-3 text-sm">
            <div><dt className="text-text-tertiary">Rider</dt><dd>{trip.rider?.fullName ?? 'Unknown'}</dd></div>
            <div><dt className="text-text-tertiary">Driver</dt><dd>{trip.driver?.user?.fullName ?? 'Unassigned'}</dd></div>
            <div><dt className="text-text-tertiary">Pickup</dt><dd>{trip.pickupAddress}</dd></div>
            <div><dt className="text-text-tertiary">Destination</dt><dd>{trip.destinationAddress}</dd></div>
            <div><dt className="text-text-tertiary">Vehicle Type</dt><dd>{trip.vehicleType}</dd></div>
            <div><dt className="text-text-tertiary">Fare Estimate</dt><dd>{formatFare(trip.fareEstimate)}</dd></div>
          </dl>
          <button onClick={cancelTrip} className="mt-6 px-4 py-2 bg-danger text-danger-foreground rounded text-sm hover:bg-danger">Cancel Trip</button>
          {actionError && <p className="mt-2 text-sm text-danger dark:text-danger">{actionError}</p>}
        </div>

        {/* Manual assignment — only when the backend can accept it (audit D8:
            REQUESTED/MATCHING/NO_DRIVER_FOUND; SCHEDULED 409s) */}
        <div className="bg-surface-card rounded-lg border border-border p-6">
          <h2 className="font-semibold mb-4">Assign Driver</h2>
          {trip.driverId ? (
            <p className="text-secondary dark:text-secondary text-sm">Driver already assigned: {trip.driver?.user?.fullName}</p>
          ) : !['REQUESTED', 'MATCHING', 'NO_DRIVER_FOUND'].includes(trip.status) ? (
            <p className="text-text-tertiary text-sm">Assignment is only available for unassigned trips (status {trip.status} cannot be manually assigned).</p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {drivers.map(d => (
                <div key={d.id} className="flex items-center justify-between bg-surface-input rounded p-3">
                  <div>
                    <p className="text-sm font-medium">{d.user.fullName}</p>
                    {d.distanceKm !== undefined && <p className="text-xs text-text-tertiary">{d.distanceKm.toFixed(1)} km away</p>}
                  </div>
                  <button onClick={() => assign(d.id)} disabled={assigning}
                    className="px-3 py-1.5 bg-primary text-primary-foreground rounded text-xs hover:bg-primary disabled:opacity-50">
                    Assign
                  </button>
                </div>
              ))}
              {drivers.length === 0 && <p className="text-text-tertiary text-sm">No online drivers available.</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
