import { create } from 'zustand';
import { io, type Socket } from 'socket.io-client';
import { secureGet } from '../lib/secure-storage';
import { api } from '../lib/api-client';

const SOCKET_URL =
  (process.env.EXPO_PUBLIC_SOCKET_URL as string | undefined) ?? 'http://localhost:3002';

export interface DriverOffer {
  id?: string;
  tripId?: string;
  pickupAddress?: string;
  destinationAddress?: string;
  fare?: number;
  /** Surge multiplier applied to this offer (e.g. 1.5). Optional — absent on flat fares. */
  surgeMultiplier?: number;
  /** Trip distance in meters. */
  distanceMeters?: number;
  /** Requested vehicle type (ECONOMY / COMFORT / ...). */
  vehicleType?: string;
  /** Pickup and drop-off coordinates so the offer screen can draw the trip. */
  pickupLat?: number;
  pickupLng?: number;
  destinationLat?: number;
  destinationLng?: number;
  /** Indexed access lets the consumer read additional fields at runtime. */
  [field: string]: unknown;
}

/** Incoming fare-bargaining offer (negotiation:offer socket payload). */
export interface NegotiationOfferPayload {
  offerId: string;
  pickupAddress?: string;
  destinationAddress?: string;
  vehicleType?: string;
  paymentMethod?: string;
  offeredAmount?: number;
  floorAmount?: number;
  expiresAt?: string;
  [field: string]: unknown;
}

interface DriverState {
  status: 'ONLINE' | 'OFFLINE' | 'BUSY';
  currentOffer: DriverOffer | null;
  /** Fare-bargaining offer awaiting a driver response. */
  negotiationOffer: NegotiationOfferPayload | null;
  /** Set when the rider picks this driver (negotiation:chosen) — carries the tripId. */
  chosenTripId: string | null;
  setStatus: (s: 'ONLINE' | 'OFFLINE') => Promise<void>;
  acceptOffer: () => void;
  declineOffer: () => void;
  /** Respond to a fare offer: ACCEPT (offered amount) or COUNTER (own price). */
  respondToNegotiation: (offerId: string, type: 'ACCEPT' | 'COUNTER', amount?: number) => Promise<void>;
}

export const useDriverStore = create<DriverState>()((set) => ({
  status: 'OFFLINE',
  currentOffer: null,
  negotiationOffer: null,
  chosenTripId: null,

  setStatus: async (next: 'ONLINE' | 'OFFLINE') => {
    set({ status: next });
    const socket = driverSocket();
    // Emit immediately when already connected. The single 'connect' listener
    // registered in initDriverSocket re-emits the CURRENT status after every
    // (re)connect — no per-call listener here (avoids listener leaks and
    // stale status emissions).
    if (socket.connected) {
      socket.emit('driver:status', { status: next });
    }
  },

  acceptOffer: () => {
    const { currentOffer } = useDriverStore.getState();
    // Emit the socket accept (matching worker's offer channel) AND fire the
    // authoritative REST accept so the assignment finalizes even if the
    // worker's pub/sub offer channel has already lapsed. Fire-and-forget.
    driverSocket().emit('trip:accept', (currentOffer ?? {}) as object);
    const tripId = currentOffer?.tripId ?? currentOffer?.id;
    if (tripId) {
      void api.post(`/api/v1/trips/${tripId}/accept`).catch(() => undefined);
    }
    useDriverStore.setState({ currentOffer: null });
  },

  declineOffer: () => {
    const { currentOffer } = useDriverStore.getState();
    // Include tripId so the backend can publish the decline to the correct offer channel
    driverSocket().emit('trip:decline', { tripId: currentOffer?.tripId });
    useDriverStore.setState({ currentOffer: null });
  },

  respondToNegotiation: async (offerId, type, amount) => {
    const path =
      type === 'ACCEPT'
        ? `/api/v1/negotiation/offers/${offerId}/accept`
        : `/api/v1/negotiation/offers/${offerId}/counter`;
    const res = await api
      .post(path, type === 'COUNTER' ? { amount } : undefined)
      .catch(() => null);
    if (res) {
      // Response recorded — clear the offer; the rider pick arrives as
      // `negotiation:chosen` (sets chosenTripId) or the offer expires.
      useDriverStore.setState({ negotiationOffer: null });
    }
  },
}));

// Module-scoped socket — created once on first import (or after logout).
let _socket: Socket | null = null;

function driverSocket(): Socket {
  if (!_socket) {
    // autoConnect:false — the socket must ONLY connect AFTER initDriverSocket
    // has set the JWT (layout effects run AFTER child effects, so a child
    // calling setStatus/acceptOffer first would otherwise create an
    // unauthenticated socket that the backend rejects at the handshake).
    _socket = io(SOCKET_URL, {
      transports: ['websocket'],
      autoConnect: false,
      // Exponential reconnect backoff (default delay 1s, ×2 per attempt)
      // capped at 10s, unbounded attempts: a driver app must NEVER stop
      // trying (a capped count left backgrounded drivers permanently
      // disconnected → "unavailable while toggled online", 2026-09-04).
      reconnectionDelayMax: 10000,
    });
  }
  return _socket;
}

/**
 * Disconnect the driver socket (call on logout). The socket is a module
 * singleton — tearing it down prevents stale listeners/emissions after
 * sign-out. A fresh socket is created on the next initDriverSocket() call.
 */
export function disconnectDriverSocket(): void {
  if (_socket) {
    _socket.removeAllListeners();
    _socket.disconnect();
    _socket = null;
  }
}

/** Stream the driver's position to the backend (Redis GEO set for matching). */
let _lastLocation: { lat: number; lng: number } | null = null;

export function reportDriverLocation(lat: number, lng: number): void {
  _lastLocation = { lat, lng };
  const socket = driverSocket();
  if (socket.connected) {
    socket.emit('driver:location', { lat, lng });
  }
}

/**
 * Realtime lifecycle fallback (2026-09-04): advance a trip's status over the
 * driver socket when the REST path is unavailable (e.g. dev-only sim-advance
 * missing from the deployed backend). Returns true if emitted.
 */
export function emitTripStatusUpdate(tripId: string, status: string): boolean {
  const socket = driverSocket();
  console.log('[Socket] emitTripStatusUpdate', status, 'connected=', socket.connected);
  if (socket.connected) {
    socket.emit('trip:status', { tripId, status });
    return true;
  }
  return false;
}

/**
 * Attach Socket.IO listeners. Call once at app start (e.g. from the root layout).
 * Loads the JWT from secure storage FIRST so the socket authenticates on the
 * handshake (the backend rejects token-less connections). Returns a cleanup
 * function for hot reload / unmount.
 */
export async function initDriverSocket(): Promise<() => void> {
  const accessToken = await secureGet('driver_access_token');
  const socket = driverSocket();
  // Set handshake auth BEFORE the first connect (autoConnect is false)
  socket.auth = { token: accessToken ?? '' };
  socket.connect();

  const onConnect = async () => {
    const { status } = useDriverStore.getState();
    socket.emit('driver:status', { status });
    // Re-register position immediately: after a reconnect the server-side
    // GEO entry may have expired (grace) while the UI still shows ONLINE.
    // Without this the driver is invisible to matching (2026-09-04).
    if (status !== 'OFFLINE' && _lastLocation) {
      socket.emit('driver:location', _lastLocation);
    }
  };

  const onOffer = (payload: unknown) => {
    if (payload && typeof payload === 'object') {
      useDriverStore.setState({ currentOffer: payload as DriverOffer });
    }
  };

  const onNegotiationOffer = (payload: unknown) => {
    if (payload && typeof payload === 'object') {
      useDriverStore.setState({ negotiationOffer: payload as NegotiationOfferPayload });
    }
  };

  const onNegotiationChosen = (payload: unknown) => {
    if (payload && typeof payload === 'object') {
      const tripId = (payload as { tripId?: string }).tripId;
      if (tripId) {
        useDriverStore.setState({ chosenTripId: tripId, negotiationOffer: null });
      }
    }
  };

  // Fare-bargaining: if the driver's offer window lapses we clear the stale
  // card locally. (The backend only broadcasts `negotiation:expired` to the
  // rider's room, so we also keep a client-side expiry — see B1.)
  const onNegotiationExpired = () => {
    useDriverStore.setState({ negotiationOffer: null });
  };

  // The backend broadcasts `trip:status` as { tripId, status, timestamp }
  // into the trip room — a trip lifecycle status (e.g. IN_PROGRESS), NOT this
  // driver's own ONLINE/OFFLINE/BUSY state. Do not write it into the store.
  const onTripStatus = () => {
    /* intentionally ignored — driver online-state is only set by driver:status */
  };

  socket.on('connect', onConnect);
  socket.on('trip:offer', onOffer);
  socket.on('negotiation:offer', onNegotiationOffer);
  socket.on('negotiation:chosen', onNegotiationChosen);
  socket.on('negotiation:expired', onNegotiationExpired);
  socket.on('trip:status', onTripStatus);

  return () => {
    socket.off('connect', onConnect);
    socket.off('trip:offer', onOffer);
    socket.off('negotiation:offer', onNegotiationOffer);
    socket.off('negotiation:chosen', onNegotiationChosen);
    socket.off('negotiation:expired', onNegotiationExpired);
    socket.off('trip:status', onTripStatus);
  };
}
