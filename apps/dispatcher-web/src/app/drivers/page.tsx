'use client';
/**
 * DP-003 Driver Availability Panel
 * Real-time list of online/offline/busy drivers with location.
 */
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api-client';
import { getSocket } from '@/lib/socket-client';

interface DriverInfo {
  id: string;
  status: 'ONLINE' | 'OFFLINE' | 'BUSY' | 'ON_TRIP' | 'SUSPENDED_TEMPORARY' | 'SUSPENDED_PERMANENT';
  user: { id?: string; fullName: string; phone?: string };
  vehicle?: { make: string; model: string; plate: string };
  currentLat?: number;
  currentLng?: number;
  rating: number;
  tripsToday: number;
}

const STATUS_STYLES: Record<string, string> = {
  ONLINE: 'bg-secondary/10 text-secondary border-secondary',
  BUSY: 'bg-yellow-100 text-yellow-700 border-yellow-200',
  ON_TRIP: 'bg-primary/10 text-primary border-primary',
  SUSPENDED_TEMPORARY: 'bg-accent/15 text-accent border-accent',
  SUSPENDED_PERMANENT: 'bg-danger/10 text-danger border-danger',
  OFFLINE: 'bg-muted text-muted-foreground border-border',
};

export default function DriversPage() {
  const [drivers, setDrivers] = useState<DriverInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'ONLINE' | 'BUSY' | 'ON_TRIP' | 'OFFLINE'>('all');
  const [search, setSearch] = useState('');

  const fetchDrivers = useCallback(async (): Promise<boolean> => {
    try {
      const res = await api.get<{ drivers: DriverInfo[] }>('/api/v1/dispatch/drivers');
      setDrivers(res.drivers ?? []);
      return true;
    } catch { /* keep last known */ return false; } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Exponential poll backoff: 2s on success, double per consecutive failure up to 30s.
    let pollDelay = 2000;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      const ok = await fetchDrivers();
      pollDelay = ok ? 2000 : Math.min(pollDelay * 2, 30000);
      timer = setTimeout(tick, pollDelay);
    };
    void tick();

    const socket = getSocket();
    // Backend emits driver:status with driverId = user.id, not DriverProfile.id.
    // Fall back to d.id for older/other emitters.
    const onStatus = (data: { driverId: string; status: string }) => {
      setDrivers(prev => prev.map(d =>
        (d.user?.id ? d.user.id === data.driverId : false) || d.id === data.driverId
          ? { ...d, status: data.status as DriverInfo['status'] }
          : d,
      ));
    };
    socket.on('driver:status', onStatus);

    return () => { if (timer) clearTimeout(timer); socket.off('driver:status', onStatus); };
  }, [fetchDrivers]);

  const filtered = drivers.filter(d => {
    if (filter !== 'all' && d.status !== filter) return false;
    if (search && !d.user.fullName.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const counts = {
    online: drivers.filter(d => d.status === 'ONLINE').length,
    busy: drivers.filter(d => d.status === 'BUSY' || d.status === 'ON_TRIP').length,
    offline: drivers.filter(d => d.status === 'OFFLINE').length,
  };

  if (loading) return <div className="flex items-center justify-center h-screen text-text-tertiary">Loading drivers...</div>;

  return (
    <div className="min-h-screen bg-surface-background text-text-primary p-6">
      <header className="mb-6">
        <h1 className="text-2xl font-bold">Driver Fleet</h1>
        <div className="flex gap-4 mt-2 text-sm">
          <span className="text-secondary dark:text-secondary">{counts.online} Online</span>
          <span className="text-yellow-600 dark:text-yellow-400">{counts.busy} Busy / On trip</span>
          <span className="text-text-tertiary">{counts.offline} Offline</span>
        </div>
      </header>

      <div className="flex gap-4 mb-6">
        <input
          className="bg-surface-card border border-border rounded px-3 py-2 w-64 text-sm text-text-primary placeholder-text-tertiary"
          placeholder="Search driver..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        {(['all', 'ONLINE', 'BUSY', 'ON_TRIP', 'OFFLINE'] as const).map(f => (
          <button key={f} onClick={() => setFilter(f)}
            className={`px-3 py-2 rounded text-sm ${filter === f ? 'bg-primary text-primary-foreground' : 'bg-surface-card text-text-secondary'}`}>
            {f === 'all' ? 'All' : f === 'ON_TRIP' ? 'On trip' : f.charAt(0) + f.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map(d => (
          <div key={d.id} className={`rounded-lg border p-4 ${STATUS_STYLES[d.status]}`}>
            <div className="flex justify-between items-start">
              <div>
                <p className="font-semibold text-foreground">{d.user.fullName}</p>
                <p className="text-xs text-muted-foreground">{d.vehicle ? `${d.vehicle.make} ${d.vehicle.model} · ${d.vehicle.plate}` : 'No vehicle'}</p>
              </div>
              <span className="text-xs font-bold uppercase">{d.status}</span>
            </div>
            <div className="flex gap-4 mt-3 text-xs text-muted-foreground">
              <span>Rating: {d.rating?.toFixed(1) ?? '—'}★</span>
              <span>Trips (30d): {d.tripsToday ?? 0}</span>
              {d.user.phone && <span>{d.user.phone}</span>}
            </div>
          </div>
        ))}
      </div>
      {filtered.length === 0 && <p className="text-text-tertiary mt-8 text-center">No drivers match the filter.</p>}
    </div>
  );
}
