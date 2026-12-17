'use client';

import { useState } from 'react';
import { type ActiveTrip, statusColor, formatFare } from '@/lib/types';
import { DriverPicker } from './driver-picker';

const ASSIGNABLE = ['MATCHING', 'REQUESTED', 'NO_DRIVER_FOUND'];
const REASSIGNABLE = ['MATCHED', 'DRIVER_ARRIVING', 'ARRIVED'];

/** Haversine distance in kilometres. */
function kmBetween(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(bLat - aLat);
  const dLng = rad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

interface ActiveRidesPanelProps {
  trips: ActiveTrip[];
  isLoading: boolean;
  selectedTripId: string | null;
  onSelectTrip: (tripId: string) => void;
  onTripsChanged?: () => void;
  /** Latest socket driver positions, keyed by driver profile id. */
  driverPositions?: Record<string, { lat: number; lng: number }>;
}

export function ActiveRidesPanel({ trips, isLoading, selectedTripId, onSelectTrip, onTripsChanged, driverPositions }: ActiveRidesPanelProps) {
  const [picker, setPicker] = useState<{ trip: ActiveTrip; mode: 'assign' | 'reassign' } | null>(null);
  return (
    <div className="p-3 max-h-[80vh] overflow-y-auto">
      <header className="flex items-center justify-between mb-3 px-1">
        <h2 className="text-sm font-semibold text-text-secondary">Active Rides</h2>
        <span className="text-xs text-text-tertiary">{trips.length} active</span>
      </header>

      {isLoading && <p className="text-sm text-text-tertiary p-2">Loading…</p>}

      {!isLoading && trips.length === 0 && (
        <p className="text-sm text-text-tertiary p-2">No active rides</p>
      )}

      {trips.map((r) => {
        const selected = r.id === selectedTripId;
        const color = statusColor(r.status);
        const driverName = r.driver?.user?.fullName;
        // Socket positions are keyed by DRIVER USER id (see driver:location
        // handler), not the driver profile id on the trip.
        const driverUserId = r.driver?.user?.id;
        const pos =
          (driverUserId ? driverPositions?.[driverUserId] : undefined) ??
          (r.driverId ? driverPositions?.[r.driverId] : undefined);
        // Fall back to the driver's persisted position: the backend writes it
        // on every driver:location, so ETA still works if the socket update
        // arrived before this panel mounted.
        const lat = pos?.lat ?? r.driver?.currentLat ?? null;
        const lng = pos?.lng ?? r.driver?.currentLng ?? null;
        const toPickupKm =
          lat !== null && lng !== null
            ? kmBetween(lat, lng, Number(r.pickupLat), Number(r.pickupLng))
            : null;
        const etaMin = toPickupKm !== null ? Math.max(1, Math.round((toPickupKm / 25) * 60)) : null;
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
                ? 'bg-surface-card border-primary ring-1 ring-ring/50'
                : 'bg-surface-background border-border hover:border-text-tertiary'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span
                className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-foreground"
                style={{ backgroundColor: color }}
              >
                {r.status.replace(/_/g, ' ')}
              </span>
              <span className="text-xs text-text-tertiary">
                {r.vehicleType}
                {etaMin !== null ? ` · ETA ~${etaMin} min` : ''}
              </span>
            </div>
            <p className="text-sm truncate text-text-secondary">▲ {r.pickupAddress}</p>
            <p className="text-sm truncate text-text-secondary">▼ {r.destinationAddress}</p>
            <div className="mt-2 pt-2 border-t border-border text-xs">
              <div className="flex items-center justify-between">
                <span className={driverName ? 'text-text-secondary' : 'text-accent'}>
                  {driverName ? `🚗 ${driverName}` : 'Awaiting driver…'}
                </span>
                <span className="text-text-tertiary">{formatFare(r.fareEstimate)}</span>
              </div>
              <div className="mt-1 flex items-center justify-between">
                <span className="text-text-tertiary font-mono">{r.id.slice(-8)}</span>
                {ASSIGNABLE.includes(r.status) && (
                  <button
                    onClick={(e) => { e.stopPropagation(); setPicker({ trip: r, mode: 'assign' }); }}
                    className="px-2 py-0.5 rounded bg-primary hover:bg-primary text-primary-foreground text-[10px] font-semibold transition-colors"
                  >
                    Assign
                  </button>
                )}
                {REASSIGNABLE.includes(r.status) && (
                  <button
                    onClick={(e) => { e.stopPropagation(); setPicker({ trip: r, mode: 'reassign' }); }}
                    className="px-2 py-0.5 rounded bg-accent hover:bg-accent text-accent-foreground text-[10px] font-semibold transition-colors"
                  >
                    Reassign
                  </button>
                )}
              </div>
            </div>
          </article>
        );
      })}

      {picker && (
        <DriverPicker
          tripId={picker.trip.id}
          pickupLat={picker.trip.pickupLat}
          pickupLng={picker.trip.pickupLng}
          vehicleType={picker.trip.vehicleType}
          mode={picker.mode}
          onClose={() => setPicker(null)}
          onDone={() => { setPicker(null); onTripsChanged?.(); }}
        />
      )}
    </div>
  );
}
