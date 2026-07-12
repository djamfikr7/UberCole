'use client';

import { useEffect, useState } from 'react';
import { getSocket } from '@/lib/socket-client';

interface ActiveRide {
  id: string;
  riderId: string;
  driverId?: string;
  pickupAddress: string;
  destinationAddress: string;
  status: string;
}

export function ActiveRidesPanel() {
  const [rides, setRides] = useState<ActiveRide[]>([]);

  useEffect(() => {
    const socket = getSocket();
    socket.on('trip:status', (data: { tripId: string; status: string }) => {
      setRides((prev) => prev.map((r) => r.id === data.tripId ? { ...r, status: data.status } : r));
    });
    // Initial fetch would come from /api/v1/trips?status=active
    return () => { socket.off('trip:status'); };
  }, []);

  return (
    <div className="p-3 max-h-[80vh] overflow-y-auto">
      {rides.length === 0 ? (
        <p className="text-sm text-slate-400 p-2">No active rides</p>
      ) : (
        rides.map((r) => (
          <article key={r.id} className="p-2 mb-2 rounded bg-slate-900 border border-slate-700">
            <p className="text-xs text-slate-400 mb-1">{r.status}</p>
            <p className="text-sm truncate">→ {r.pickupAddress}</p>
            <p className="text-sm truncate">→ {r.destinationAddress}</p>
          </article>
        ))
      )}
    </div>
  );
}
