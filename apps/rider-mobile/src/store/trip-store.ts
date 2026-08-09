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

  setTrip: (trip) => set({ currentTrip: trip }),

  updateTripStatus: (status) => {
    const trip = get().currentTrip;
    if (trip) {
      set({ currentTrip: { ...trip, status } });
    }
  },

  clearTrip: () =>
    set({
      currentTrip: null,
      pickup: null,
      dropoff: null,
      fareEstimate: null,
      isEstimating: false,
    }),
}));