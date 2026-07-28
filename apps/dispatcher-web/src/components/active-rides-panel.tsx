'use client';

import { type ActiveTrip, statusColor, formatFare } from '@/lib/types';

interface ActiveRidesPanelProps {
  trips: ActiveTrip[];
  isLoading: boolean;
  selectedTripId: string | null;
  onSelectTrip: (tripId: string) => void;
}

export function ActiveRidesPanel({ trips, isLoading, selectedTripId, onSelectTrip }: ActiveRidesPanelProps) {
  return (
    <div className="p-3 max-h-[80vh] overflow-y-auto">
      <header className="flex items-center justify-between mb-3 px-1">
        <h2 className="text-sm font-semibold text-slate-200">Active Rides</h2>
        <span className="text-xs text-slate-500">{trips.length} active</span>
      </header>

      {isLoading && <p className="text-sm text-slate-400 p-2">Loading…</p>}

      {!isLoading && trips.length === 0 && (
        <p className="text-sm text-slate-500 p-2">No active rides</p>
      )}

      {trips.map((r) => {
        const selected = r.id === selectedTripId;
        const color = statusColor(r.status);
        const driverName = r.driver?.user?.fullName;
        return (
          <article
            key={r.id}
            onClick={() => onSelectTrip(r.id)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') onSelectTrip(r.id);
            }}
            className={`p-3 mb-2 rounded-lg border transition-colors cursor-pointer ${
              selected
                ? 'bg-slate-800 border-sky-500 ring-1 ring-sky-500/50'
                : 'bg-slate-900 border-slate-700 hover:border-slate-600'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span
                className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-slate-900"
                style={{ backgroundColor: color }}
              >
                {r.status.replace(/_/g, ' ')}
              </span>
              <span className="text-xs text-slate-500">{r.vehicleType}</span>
            </div>
            <p className="text-sm truncate text-slate-300">▲ {r.pickupAddress}</p>
            <p className="text-sm truncate text-slate-300">▼ {r.destinationAddress}</p>
            <div className="mt-2 pt-2 border-t border-slate-800 text-xs">
              <div className="flex items-center justify-between">
                <span className={driverName ? 'text-slate-300' : 'text-amber-400'}>
                  {driverName ? `🚗 ${driverName}` : 'Awaiting driver…'}
                </span>
                <span className="text-slate-500">{formatFare(r.fareEstimate)}</span>
              </div>
              <div className="mt-1 text-right text-slate-600 font-mono">{r.id.slice(-8)}</div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
