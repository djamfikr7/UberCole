'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api-client';

interface DriverOption {
  id: string;
  userId: string;
  fullName: string | null;
  phone: string | null;
  ratingAvg: number;
  totalTrips: number;
  vehicle: { type: string; make: string | null; model: string | null; color: string | null; plateNumber: string | null } | null;
  distanceKm: number | null;
}

interface DriverPickerProps {
  tripId: string;
  pickupLat: number;
  pickupLng: number;
  vehicleType: string;
  mode: 'assign' | 'reassign';
  /** Optional search radius in km; omitted lets backend default apply. */
  radius?: number;
  onClose: () => void;
  onDone: () => void;
}

export function DriverPicker({ tripId, pickupLat, pickupLng, vehicleType, mode, radius, onClose, onDone }: DriverPickerProps) {
  const [drivers, setDrivers] = useState<DriverOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchDrivers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ lat: String(pickupLat), lng: String(pickupLng) });
      // No hardcoded radius: let the backend default apply unless the caller
      // supplies one from state/fare configuration.
      if (radius !== undefined && Number.isFinite(radius)) params.set('radius', String(radius));
      if (vehicleType) params.set('vehicleType', vehicleType);
      const res = await api.get<{ drivers: DriverOption[] }>(
        `/api/v1/dispatcher/available-drivers?${params}`,
      );
      setDrivers(res.drivers ?? []);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to fetch drivers');
    } finally {
      setLoading(false);
    }
  }, [pickupLat, pickupLng, vehicleType, radius]);

  useEffect(() => {
    fetchDrivers();
  }, [fetchDrivers]);

  const handleAssign = async (driverProfileId: string) => {
    setSubmitting(driverProfileId);
    setError(null);
    try {
      const endpoint = mode === 'assign' ? '/api/v1/dispatcher/assign' : '/api/v1/dispatcher/reassign';
      const body = mode === 'assign'
        ? { tripId, driverProfileId }
        : { tripId, newDriverProfileId: driverProfileId };
      await api.post(endpoint, body);
      onDone();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Assignment failed');
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={onClose}>
      <div
        className="w-96 max-h-[80vh] overflow-y-auto bg-surface-card rounded-xl border border-border shadow-2xl p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-text-secondary">
            {mode === 'assign' ? 'Assign Driver' : 'Reassign Driver'}
          </h3>
          <button onClick={onClose} className="text-text-tertiary hover:text-text-primary text-lg leading-none">&times;</button>
        </div>

        {loading && <p className="text-sm text-text-tertiary py-4 text-center">Searching nearby drivers…</p>}

        {error && (
          <p className="text-xs text-danger bg-danger/10 rounded px-2 py-1 mb-2">{error}</p>
        )}

        {!loading && drivers.length === 0 && !error && (
          <p className="text-sm text-text-tertiary py-4 text-center">No available drivers nearby</p>
        )}

        <ul className="space-y-2">
          {drivers.map((d) => (
            <li key={d.id} className="flex items-center justify-between p-2 rounded-lg bg-surface-background border border-border">
              <div className="min-w-0">
                <p className="text-sm text-text-secondary truncate">{d.fullName ?? 'Unknown'}</p>
                <p className="text-xs text-text-tertiary">
                  ⭐ {d.ratingAvg.toFixed(1)} · {d.totalTrips} trips
                  {d.distanceKm != null && ` · ${d.distanceKm.toFixed(1)} km`}
                </p>
                {d.vehicle && (
                  <p className="text-xs text-text-tertiary truncate">
                    {d.vehicle.color ?? ''} {d.vehicle.make ?? ''} {d.vehicle.model ?? ''} ({d.vehicle.plateNumber ?? ''})
                  </p>
                )}
              </div>
              <button
                onClick={() => handleAssign(d.id)}
                disabled={submitting !== null}
                className="ml-2 shrink-0 px-3 py-1.5 text-xs font-medium rounded-md bg-primary hover:bg-primary disabled:opacity-50 text-primary-foreground transition-colors"
              >
                {submitting === d.id ? '…' : mode === 'assign' ? 'Assign' : 'Reassign'}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
