'use client';

import { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { getSocket } from '@/lib/socket-client';
import { api } from '@/lib/api-client';
import { type ActiveTrip } from '@/lib/types';

const DispatchMap = dynamic(() => import('@/components/dispatch-map').then((m) => m.DispatchMap), {
  ssr: false,
  loading: () => <div className="flex items-center justify-center h-screen text-slate-400">Loading map…</div>,
});

const ActiveRides = dynamic(() => import('@/components/active-rides-panel').then((m) => m.ActiveRidesPanel), {
  ssr: false,
});

const TERMINAL = [
  'COMPLETED',
  'CANCELLED_BY_RIDER',
  'CANCELLED_BY_DRIVER',
  'CANCELLED_BY_SYSTEM',
  'NO_DRIVER_FOUND',
];

export default function DispatchDashboard() {
  const [trips, setTrips] = useState<ActiveTrip[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);

  const fetchActiveTrips = useCallback(async () => {
    try {
      const res = await api.get<{ trips: ActiveTrip[] }>('/api/v1/trips?status=active');
      setTrips(res.trips ?? []);
    } catch {
      /* keep the last known list on transient errors */
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchActiveTrips();
    // Polling is the reliable source of truth for the dispatcher role (trip:status
    // events are scoped to trip rooms, not broadcast to dispatchers).
    const interval = setInterval(fetchActiveTrips, 4000);

    // Best-effort immediate updates if a trip:status event does reach us.
    const socket = getSocket();
    socket.on('trip:status', (data: { tripId: string; status: string }) => {
      setTrips((prev) => {
        if (TERMINAL.includes(data.status)) {
          return prev.filter((r) => r.id !== data.tripId);
        }
        return prev.map((r) => (r.id === data.tripId ? { ...r, status: data.status } : r));
      });
    });

    return () => {
      clearInterval(interval);
      socket.off('trip:status');
    };
  }, [fetchActiveTrips]);

  return (
    <main className="relative h-screen w-screen overflow-hidden">
      <DispatchMap trips={trips} selectedTripId={selectedTripId} />
      <aside className="absolute top-4 right-4 w-80 bg-slate-800/95 backdrop-blur rounded-lg border border-slate-700 shadow-xl">
        <ActiveRides
          trips={trips}
          isLoading={isLoading}
          selectedTripId={selectedTripId}
          onSelectTrip={setSelectedTripId}
          onTripsChanged={fetchActiveTrips}
        />
      </aside>
      <header className="absolute top-4 left-4 px-4 py-2 bg-slate-800/95 backdrop-blur rounded-lg border border-slate-700">
        <h1 className="font-bold">UberCole Dispatcher</h1>
        <p className="text-xs text-slate-400">Live fleet console</p>
      </header>
    </main>
  );
}
