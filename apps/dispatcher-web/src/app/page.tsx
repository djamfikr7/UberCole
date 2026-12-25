'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { getSocket } from '@/lib/socket-client';
import { api, ApiError } from '@/lib/api-client';
import { type ActiveTrip } from '@/lib/types';

const DispatchMap = dynamic(() => import('@/components/dispatch-map').then((m) => m.DispatchMap), {
  ssr: false,
  loading: () => <div className="flex items-center justify-center h-screen text-text-tertiary">Loading map…</div>,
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

interface Metrics {
  activeTrips: number;
  onlineDrivers: number;
  busyDrivers: number;
  waitingRequests: number;
  completedToday: number;
  avgWaitSeconds: number;
  supplyDemandRatio: number;
}

interface MeResponse {
  user: { id: string; fullName: string; role: string };
}

const ALLOWED_ROLES = ['DISPATCHER', 'ADMIN'];

function fmtWait(sec: number): string {
  if (sec <= 0) return '0s';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${s.toString().padStart(2, '0')}s` : `${s}s`;
}

export default function DispatchDashboard() {
  const router = useRouter();
  const [trips, setTrips] = useState<ActiveTrip[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  // Live driver positions from the socket, keyed by driver USER id — the
  // backend emits driver:location with driverId = user.id.
  const [driverPositions, setDriverPositions] = useState<Record<string, { lat: number; lng: number }>>({});
  const [authorized, setAuthorized] = useState(false);
  const tripRoomsRef = useRef<Set<string>>(new Set());

  // Server-side role enforcement: middleware only checks cookie presence.
  useEffect(() => {
    let cancelled = false;
    api.get<MeResponse>('/api/v1/auth/me')
      .then((res) => {
        if (cancelled) return;
        if (!ALLOWED_ROLES.includes(res.user?.role)) {
          router.replace('/login');
          return;
        }
        setAuthorized(true);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        if (e instanceof ApiError && e.status === 401) {
          localStorage.removeItem('dispatcher_access_token');
          localStorage.removeItem('dispatcher_refresh_token');
          document.cookie = 'dispatcher_access_token=; path=/; max-age=0; SameSite=Lax';
        }
        router.replace('/login');
      });
    return () => { cancelled = true; };
  }, [router]);

  const fetchActiveTrips = useCallback(async (): Promise<boolean> => {
    try {
      // Backend default limit is 20 — request 100 so trips 21+ are not hidden.
      const res = await api.get<{ trips: ActiveTrip[] }>('/api/v1/trips?status=active&limit=100');
      const list = res.trips ?? [];
      setTrips(list);
      return true;
    } catch {
      /* keep the last known list on transient errors */
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const fetchMetrics = useCallback(async (): Promise<boolean> => {
    try {
      const res = await api.get<Metrics>('/api/v1/dispatch/metrics');
      setMetrics(res);
      return true;
    } catch { /* keep last */ return false; }
  }, []);

  useEffect(() => {
    if (!authorized) return;
    // Exponential poll backoff: 2s on success, double per consecutive failure
    // up to 30s, reset on success — stops hammering a downed backend.
    const POLL_MIN_MS = 2000;
    const POLL_MAX_MS = 30000;
    let pollDelay = POLL_MIN_MS;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const tick = async () => {
      const [tripsOk, metricsOk] = await Promise.all([fetchActiveTrips(), fetchMetrics()]);
      pollDelay = tripsOk && metricsOk ? POLL_MIN_MS : Math.min(pollDelay * 2, POLL_MAX_MS);
      timer = setTimeout(tick, pollDelay);
    };
    void tick();

    const socket = getSocket();
    const onTripStatus = (data: { tripId: string; status: string }) => {
      if (!data?.tripId || !data.status) return;
      if (!TERMINAL.includes(data.status) && !tripRoomsRef.current.has(data.tripId)) {
        // A newly created ride may be assigned before this console has joined
        // its room. The active-trip API is the recovery source for that gap.
        void fetchActiveTrips();
        return;
      }
      setTrips((prev) => {
        if (TERMINAL.includes(data.status)) {
          return prev.filter((r) => r.id !== data.tripId);
        }
        return prev.map((r) => (r.id === data.tripId ? { ...r, status: data.status } : r));
      });
    };

    const onMatchFound = () => { void fetchActiveTrips(); };
    const onMatchFailed = (data: { tripId?: string }) => {
      if (data?.tripId) setTrips((prev) => prev.filter((trip) => trip.id !== data.tripId));
      void fetchActiveTrips();
    };
    const onConnect = () => {
      // Socket.IO rooms are cleared on disconnect, so restore subscriptions
      // from the latest API-backed active-trip set after every reconnect.
      for (const tripId of tripRoomsRef.current) socket.emit('trip:join', tripId);
    };
    socket.on('trip:status', onTripStatus);
    socket.on('match:found', onMatchFound);
    socket.on('match:failed', onMatchFailed);
    socket.on('connect', onConnect);
    if (socket.connected) onConnect();

    const onDriverLocation = (data: { driverId?: string; lat?: number; lng?: number }) => {
      if (!data?.driverId || typeof data.lat !== 'number' || typeof data.lng !== 'number') return;
      const driverId = data.driverId;
      const lat = data.lat;
      const lng = data.lng;
      setDriverPositions((prev) => ({ ...prev, [driverId]: { lat, lng } }));
    };
    socket.on('driver:location', onDriverLocation);

    return () => {
      if (timer) clearTimeout(timer);
      socket.off('trip:status', onTripStatus);
      socket.off('match:found', onMatchFound);
      socket.off('match:failed', onMatchFailed);
      socket.off('connect', onConnect);
      socket.off('driver:location', onDriverLocation);
    };
  }, [authorized, fetchActiveTrips, fetchMetrics]);

  // Dispatcher sockets can join authorized trip rooms. Join current active
  // rides as the API snapshot changes and leave terminal/removed rides.
  useEffect(() => {
    if (!authorized) return;
    const socket = getSocket();
    const desired = new Set(trips.map((trip) => trip.id));
    if (socket.connected) {
      for (const tripId of tripRoomsRef.current) {
        if (!desired.has(tripId)) socket.emit('trip:leave', tripId);
      }
      for (const tripId of desired) {
        if (!tripRoomsRef.current.has(tripId)) socket.emit('trip:join', tripId);
      }
    }
    tripRoomsRef.current = desired;
  }, [authorized, trips]);

  useEffect(() => () => {
    const socket = getSocket();
    if (socket.connected) {
      for (const tripId of tripRoomsRef.current) socket.emit('trip:leave', tripId);
    }
    tripRoomsRef.current.clear();
  }, []);

  if (!authorized) {
    return <div className="flex h-screen items-center justify-center text-text-tertiary">Verifying session…</div>;
  }

  return (
    <main className="relative h-screen w-screen overflow-hidden">
      <DispatchMap trips={trips} selectedTripId={selectedTripId} />

      {/* Real-time metrics bar */}
      <header className="absolute top-4 left-4 right-[22rem] z-10 flex items-center gap-3">
        <div className="px-4 py-2 bg-surface-card/95 backdrop-blur rounded-lg border border-border shadow-lg">
          <h1 className="font-bold text-sm text-text-primary">UberCole Dispatcher</h1>
          <p className="text-[10px] text-text-tertiary">Live fleet console</p>
        </div>
        {metrics && (
          <div className="flex items-center gap-2">
            <div className="px-3 py-2 bg-surface-card/95 backdrop-blur rounded-lg border border-border text-center">
              <p className="text-lg font-bold text-secondary leading-none">{metrics.activeTrips}</p>
              <p className="text-[9px] text-text-tertiary mt-0.5">Active Trips</p>
            </div>
            <div className="px-3 py-2 bg-surface-card/95 backdrop-blur rounded-lg border border-border text-center">
              <p className="text-lg font-bold text-primary leading-none">{fmtWait(metrics.avgWaitSeconds)}</p>
              <p className="text-[9px] text-text-tertiary mt-0.5">Avg Wait</p>
            </div>
            <div className="px-3 py-2 bg-surface-card/95 backdrop-blur rounded-lg border border-border text-center">
              <p className="text-lg font-bold text-accent leading-none">{metrics.waitingRequests}</p>
              <p className="text-[9px] text-text-tertiary mt-0.5">Queue</p>
            </div>
            <div className="px-3 py-2 bg-surface-card/95 backdrop-blur rounded-lg border border-border text-center">
              <p className="text-lg font-bold text-secondary leading-none">{metrics.onlineDrivers}</p>
              <p className="text-[9px] text-text-tertiary mt-0.5">Online</p>
            </div>
            <div className="px-3 py-2 bg-surface-card/95 backdrop-blur rounded-lg border border-border text-center">
              <p className={`text-lg font-bold leading-none ${metrics.supplyDemandRatio >= 100 ? 'text-secondary' : 'text-danger'}`}>{metrics.supplyDemandRatio}%</p>
              <p className="text-[9px] text-text-tertiary mt-0.5">Supply/Demand</p>
            </div>
          </div>
        )}
      </header>

      {/* Active rides panel */}
      <aside className="absolute top-4 right-4 w-80 bg-surface-card/95 backdrop-blur rounded-lg border border-border shadow-xl">
        <ActiveRides
          trips={trips}
          isLoading={isLoading}
          selectedTripId={selectedTripId}
          onSelectTrip={setSelectedTripId}
          onTripsChanged={fetchActiveTrips}
          driverPositions={driverPositions}
        />
      </aside>
    </main>
  );
}
