'use client';

import { useEffect, useState } from 'react';
import { getSocket } from '@/lib/socket-client';
import { api } from '@/lib/api-client';

interface ActiveRide {
  id: string;
  riderId: string;
  driverId?: string;
  pickupAddress: string;
  destinationAddress: string;
  status: string;
  vehicleType: string;
  fareEstimate: number;
}

export function ActiveRidesPanel() {
  const [rides, setRides] = useState<ActiveRide[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Initial fetch of active trips
  useEffect(() => {
    let cancelled = false;

    async function fetchActiveTrips() {
      try {
        const res = await api.get<{ trips: ActiveRide[] }>('/api/v1/trips?status=active');
        if (!cancelled) {
          setRides(res.trips ?? []);
          setIsLoading(false);
        }
      } catch {
        if (!cancelled) setIsLoading(false);
      }
    }

    fetchActiveTrips();

    const socket = getSocket();
    socket.on('trip:status', (data: { tripId: string; status: string }) => {
      setRides((prev) => {
        // Update status if trip exists
        const updated = prev.map((r) =>
          r.id === data.tripId ? { ...r, status: data.status } : r
        );
        // If trip is completed/cancelled, remove it from active list
        const terminalStatuses = ['COMPLETED', 'CANCELLED_BY_RIDER', 'CANCELLED_BY_DRIVER'];
        if (terminalStatuses.includes(data.status)) {
          return updated.filter((r) => r.id !== data.tripId);
        }
        // If new trip and not in list, refetch
        if (!prev.some((r) => r.id === data.tripId) && data.status === 'REQUESTED') {
          fetchActiveTrips();
        }
        return updated;
      });
    });

    return () => {
      cancelled = true;
      socket.off('trip:status');
    };
  }, []);

  const statusColors: Record<string, string> = {
    REQUESTED: 'text-amber-400',
    MATCHING: 'text-amber-400',
    MATCHED: 'text-sky-400',
    DRIVER_ARRIVING: 'text-sky-400',
    IN_PROGRESS: 'text-emerald-400',
  };

  return (
    <div className="p-3 max-h-[80vh] overflow-y-auto">
      <header className="flex items-center justify-between mb-3 px-1">
        <h2 className="text-sm font-semibold text-slate-200">Active Rides</h2>
        <span className="text-xs text-slate-500">{rides.length} active</span>
      </header>

      {isLoading && <p className="text-sm text-slate-400 p-2">Loading…</p>}

      {!isLoading && rides.length === 0 && (
        <p className="text-sm text-slate-500 p-2">No active rides</p>
      )}

      {rides.map((r) => (
        <article
          key={r.id}
          className="p-3 mb-2 rounded-lg bg-slate-900 border border-slate-700 hover:border-slate-600 transition-colors"
        >
          <div className="flex items-center justify-between mb-2">
            <span className={`text-xs font-medium ${statusColors[r.status] ?? 'text-slate-400'}`}>
              {r.status.replace(/_/g, ' ')}
            </span>
            <span className="text-xs text-slate-500">{r.vehicleType}</span>
          </div>
          <p className="text-sm truncate text-slate-300"> pickup {r.pickupAddress}</p>
          <p className="text-sm truncate text-slate-300"> dropoff {r.destinationAddress}</p>
          <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-800">
            <span className="text-xs text-slate-500">
              ${r.fareEstimate?.toFixed(2) ?? '—'}
            </span>
            <span className="text-xs text-slate-500 font-mono">
              {r.id.slice(-8)}
            </span>
          </div>
        </article>
      ))}
    </div>
  );
}
