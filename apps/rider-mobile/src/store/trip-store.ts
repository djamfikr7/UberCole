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

// ─── G7: snapshot persistence (web localStorage / native SecureStore) ──
const SNAPSHOT_KEY = 'ubercole_trip_snapshot';

async function storageGet(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return typeof window !== 'undefined' ? localStorage.getItem(key) : null;
  }
  const SecureStore = await import('expo-secure-store');
  return SecureStore.getItemAsync(key);
}

async function storageSet(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') localStorage.setItem(key, value);
    return;
  }
  const SecureStore = await import('expo-secure-store');
  await SecureStore.setItemAsync(key, value);
}

async function storageRemove(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') localStorage.removeItem(key);
    return;
  }
  const SecureStore = await import('expo-secure-store');
  await SecureStore.deleteItemAsync(key);
}

export type TripStatus =
  | 'idle'
  | 'estimating'
  | 'searching'
  | 'driver_matched'
  | 'driver_arriving'
  | 'arrived'
  | 'in_progress'
  | 'completed'
  | 'no_driver_found'
  | 'cancelled';

export interface Location {
  latitude: number;
  longitude: number;
  address?: string;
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
}

/** G7: server trip status → store TripStatus mapping (home card states). */
const SERVER_TO_STORE: Record<string, TripStatus> = {
  REQUESTED: 'searching',
  MATCHING: 'searching',
  NO_DRIVER_FOUND: 'no_driver_found',
  MATCHED: 'driver_matched',
  DRIVER_ARRIVING: 'driver_arriving',
  ARRIVED: 'arrived',
  IN_PROGRESS: 'in_progress',
};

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
  driver?: {
    id: string;
    fullName: string;
    ratingAvg: number;
    phone?: string | null;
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
    set({ currentTrip: trip });
    // G7: persist snapshot so a restart can restore the active-trip card
    if (trip.status !== 'completed' && trip.status !== 'cancelled') {
      void storageSet(SNAPSHOT_KEY, JSON.stringify(trip)).catch(() => {});
    }
  },

  updateTripStatus: (status) => {
    const trip = get().currentTrip;
    if (trip) {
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
          set({ currentTrip: parsed });
        } catch {
          await storageRemove(SNAPSHOT_KEY);
        }
      }

      // Reconcile with the backend — the server is the source of truth.
      const token = await storageGet('ubercole_access_token');
      if (!token) return;
      const res = await fetch(`${(process.env as Record<string, string>).EXPO_PUBLIC_API_URL || 'http://localhost:3001'}/api/v1/trips?status=active&limit=1`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const { trips } = (await res.json()) as { trips: ServerTrip[] };
      const active = trips[0];
      if (!active) {
        // Nothing active on the server — drop any stale snapshot
        if (get().currentTrip) void storageRemove(SNAPSHOT_KEY).catch(() => {});
        return;
      }
      const mapped = SERVER_TO_STORE[active.status] ?? 'searching';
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
                fullName: active.driver.fullName,
                rating: Number(active.driver.ratingAvg ?? 0),
                ...(active.driver.phone ? { phone: active.driver.phone } : {}),
                vehicle: {
                  make: active.driver.activeVehicle?.make ?? '',
                  model: active.driver.activeVehicle?.model ?? '',
                  color: active.driver.activeVehicle?.color ?? '',
                  licensePlate: active.driver.activeVehicle?.plateNumber ?? '',
                },
              } as TripDriver
            }
          : {}),
        ...(active.createdAt ? { createdAt: active.createdAt } : {}),
      };
      set({ currentTrip: trip });
      await storageSet(SNAPSHOT_KEY, JSON.stringify(trip)).catch(() => {});
    } catch {
      // Non-fatal: rehydration failure just leaves the store empty
    }
  },
}));