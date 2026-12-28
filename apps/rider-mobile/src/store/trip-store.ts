/**
 * trip-store.ts — Zustand store for Rider trip state.
 *
 * Tracks:
 *  - Current trip lifecycle (idle → searching → matched → active → complete)
 *  - Fare estimate before requesting
 *  - Pickup/drop-off coordinates
 *  - Socket.IO connection for real-time updates
 */

import { create } from 'zustand';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { apiRequest } from '../lib/api-client';
import {
  canAdvanceRiderPhase,
  type RiderPhase,
} from '../lib/trip-status';

// ─── G7: snapshot persistence (web localStorage / native SecureStore) ──
const SNAPSHOT_KEY = 'ubercole_trip_snapshot';

async function storageGet(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return typeof window !== 'undefined' ? localStorage.getItem(key) : null;
  }
  return SecureStore.getItemAsync(key);
}

async function storageSet(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') localStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function storageRemove(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') localStorage.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export type TripStatus = RiderPhase;

export interface Location {
  latitude: number;
  longitude: number;
  address?: string;
  heading?: number;
}

export interface FareEstimate {
  currency: string;
  baseFare: number;
  distanceFare: number;
  timeFare: number;
  surgeMultiplier: number;
  total: number;
  estimatedDuration: number; // seconds
  estimatedDistance: number; // meters
}

export interface TripDriver {
  id: string;
  fullName: string;
  rating: number;
  phone?: string;
  vehicle: {
    make: string;
    model: string;
    color: string;
    licensePlate: string;
    type?: string;
  };
  location?: Location;
}

export interface CurrentTrip {
  tripId: string;
  status: TripStatus;
  pickup: Location;
  dropoff?: Location;
  fareEstimate?: FareEstimate;
  driver?: TripDriver;
  driverEta?: number; // seconds
  createdAt?: string;
  /** ISO pickup time for scheduled (Later) rides; absent = ASAP. */
  scheduledFor?: string;
}

/** G7: server trip status → store TripStatus mapping (home card states). */
const SERVER_TO_STORE: Record<string, TripStatus> = {
  REQUESTED: 'searching',
  MATCHING: 'searching',
  // T-05: SCHEDULED is intentionally absent — a future booking must never
  // rehydrate as an active "searching" card. `/trips?status=active` now
  // excludes SCHEDULED on the server as well.
  NO_DRIVER_FOUND: 'no_driver_found',
  COMPLETED: 'completed',
  CANCELLED_BY_RIDER: 'cancelled',
  CANCELLED_BY_DRIVER: 'cancelled',
  CANCELLED_BY_SYSTEM: 'cancelled',
  MATCHED: 'driver_matched',
  DRIVER_ARRIVING: 'driver_arriving',
  ARRIVED: 'arrived',
  IN_PROGRESS: 'in_progress',
};

/** Server statuses a rider may cancel before a retry (F04). */
const RIDER_RETRY_CANCELLABLE_STATUSES = new Set([
  'REQUESTED', 'MATCHING', 'SCHEDULED', 'MATCHED', 'DRIVER_ARRIVING',
]);

export interface ServerTrip {
  id: string;
  status: string;
  pickupLat: number;
  pickupLng: number;
  pickupAddress: string;
  destinationLat?: number | null;
  destinationLng?: number | null;
  destinationAddress?: string | null;
  fareEstimate?: number | null;
  createdAt?: string;
  scheduledFor?: string | null;
  driver?: {
    id: string;
    ratingAvg: number;
    currentLat: number | null;
    currentLng: number | null;
    user?: { fullName: string; phone?: string | null } | null;
    activeVehicle?: { make: string; model: string; color: string; plateNumber: string } | null;
  } | null;
}

interface TripState {
  currentTrip: CurrentTrip | null;
  pickup: Location | null;
  dropoff: Location | null;
  fareEstimate: FareEstimate | null;
  isEstimating: boolean;

  // Actions
  setPickup: (location: Location) => void;
  setDropoff: (location: Location) => void;
  setFareEstimate: (fare: FareEstimate) => void;
  setIsEstimating: (v: boolean) => void;
  setTrip: (trip: CurrentTrip) => void;
  updateTripStatus: (status: TripStatus) => void;
  clearTrip: () => void;

  // G7: restart resilience
  rehydrateTrip: () => Promise<void>;

  /**
   * Reset local trip state AND clear any lingering non-terminal server trip
   * for this rider. Called before retrying a ride (e.g. after NO_DRIVER_FOUND)
   * so a stale snapshot or server-side MATCHING/IN_PROGRESS row can never
   * block the next request with ACTIVE_TRIP_EXISTS.
   */
  resetTripState: () => Promise<void>;
}

export const useTripStore = create<TripState>()((set, get) => ({
  currentTrip: null,
  pickup: null,
  dropoff: null,
  fareEstimate: null,
  isEstimating: false,

  setPickup: (location) => set({ pickup: location }),

  setDropoff: (location) => set({ dropoff: location }),

  setFareEstimate: (fare) => set({ fareEstimate: fare, isEstimating: false }),

  setIsEstimating: (v) => set({ isEstimating: v }),

  setTrip: (trip) => {
    const existing = get().currentTrip;
    // F03: never allow a delayed event/poll to regress the rider's phase or
    // overwrite a terminal state (completed / no_driver_found / cancelled).
    if (existing && existing.tripId === trip.tripId) {
      if (!canAdvanceRiderPhase(existing.status, trip.status)) return;
    }
    set({ currentTrip: trip });
    // G7: persist snapshot so a restart can restore the active-trip card.
    // Terminal states must never be persisted — otherwise a restart or a
    // retry can resurrect a dead NO_DRIVER_FOUND / cancelled trip.
    if (trip.status !== 'completed' && trip.status !== 'cancelled' && trip.status !== 'no_driver_found') {
      void storageSet(SNAPSHOT_KEY, JSON.stringify(trip)).catch(() => {});
    } else {
      void storageRemove(SNAPSHOT_KEY).catch(() => {});
    }
  },

  updateTripStatus: (status) => {
    const trip = get().currentTrip;
    if (trip) {
      if (!canAdvanceRiderPhase(trip.status, status)) return;
      const next = { ...trip, status };
      set({ currentTrip: next });
      if (status === 'completed' || status === 'cancelled' || status === 'no_driver_found') {
        void storageRemove(SNAPSHOT_KEY).catch(() => {});
      } else {
        void storageSet(SNAPSHOT_KEY, JSON.stringify(next)).catch(() => {});
      }
    }
  },

  clearTrip: () => {
    set({
      currentTrip: null,
      pickup: null,
      dropoff: null,
      fareEstimate: null,
      isEstimating: false,
    });
    void storageRemove(SNAPSHOT_KEY).catch(() => {});
  },

  // G7: restore the active trip after an app restart. Local snapshot first
  // (instant UI), then reconcile with the server's truth (/trips?status=active).
  rehydrateTrip: async () => {
    try {
      const snapshot = await storageGet(SNAPSHOT_KEY);
      if (snapshot) {
        try {
          const parsed = JSON.parse(snapshot) as CurrentTrip;
          // Never resurrect a terminal trip from a local snapshot.
          if (
            parsed.status !== 'completed' &&
            parsed.status !== 'cancelled' &&
            parsed.status !== 'no_driver_found'
          ) {
            set({ currentTrip: parsed });
          } else {
            await storageRemove(SNAPSHOT_KEY);
          }
        } catch {
          await storageRemove(SNAPSHOT_KEY);
        }
      }

      // Reconcile with the backend — the server is the source of truth.
      // Use apiRequest (not raw fetch) so the auto-refresh handles expired tokens.
      const res = await apiRequest<{ trips: ServerTrip[] }>('/trips?status=active&limit=1');
      if (!res.ok) return;
      const trips = res.data.trips ?? [];
      const active = trips[0];
      if (!active) {
        // Nothing active on the server — drop any stale snapshot
        if (get().currentTrip) {
          set({ currentTrip: null });
          void storageRemove(SNAPSHOT_KEY).catch(() => {});
        }
        return;
      }
      const mapped = SERVER_TO_STORE[active.status];
      if (!mapped) return;
      const trip: CurrentTrip = {
        tripId: active.id,
        status: mapped,
        pickup: {
          latitude: active.pickupLat,
          longitude: active.pickupLng,
          address: active.pickupAddress,
        },
        ...(active.destinationLat != null && active.destinationLng != null
          ? {
              dropoff: {
                latitude: active.destinationLat,
                longitude: active.destinationLng,
                ...(active.destinationAddress ? { address: active.destinationAddress } : {}),
              },
            }
          : {}),
        ...(active.fareEstimate != null
          ? { fareEstimate: { currency: 'DZD', total: active.fareEstimate } as FareEstimate }
          : {}),
        ...(active.driver
          ? {
              driver: {
                id: active.driver.id,
                fullName: active.driver.user?.fullName ?? '',
                rating: Number(active.driver.ratingAvg ?? 0),
                ...(active.driver.user?.phone ? { phone: active.driver.user.phone } : {}),
                vehicle: {
                  make: active.driver.activeVehicle?.make ?? '',
                  model: active.driver.activeVehicle?.model ?? '',
                  color: active.driver.activeVehicle?.color ?? '',
                  licensePlate: active.driver.activeVehicle?.plateNumber ?? '',
                },
                // Include driver's live location from backend
                ...(active.driver.currentLat != null && active.driver.currentLng != null
                  ? { location: { latitude: active.driver.currentLat, longitude: active.driver.currentLng } }
                  : {}),
              } as TripDriver
            }
          : {}),
        ...(active.createdAt ? { createdAt: active.createdAt } : {}),
        ...(active.scheduledFor ? { scheduledFor: active.scheduledFor } : {}),
      };
      set({ currentTrip: trip });
      await storageSet(SNAPSHOT_KEY, JSON.stringify(trip)).catch(() => {});
    } catch {
      /* rehydration is best-effort; the active trip screen polls the server */
    }
  },

  resetTripState: async () => {
    // 1. Clear local cache immediately so the UI is usable even offline.
    get().clearTrip();
    // 2. Cancel ONLY server trips that the rider is allowed to cancel and
    //    that belong to a retryable pre-arrival state. ARRIVED / IN_PROGRESS
    //    must never be cancelled here (backend refuses with 409) and an
    //    unrelated SCHEDULED ride must not be destroyed by a failed match.
    try {
      const res = await apiRequest<{ trips: ServerTrip[] }>('/trips?status=active&limit=10');
      if (!res.ok) return;
      const active = (res.data.trips ?? []).filter((t) =>
        RIDER_RETRY_CANCELLABLE_STATUSES.has(t.status),
      );
      await Promise.all(
        active.map((t) =>
          apiRequest(`/trips/${t.id}/cancel`, {
            method: 'POST',
            body: { reason: 'Rider reset after failed match' },
          }).catch(() => {}),
        ),
      );
    } catch {
      /* offline — local cache is already reset; request-ride will surface errors */
    }
  },
}));
