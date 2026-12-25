import { create } from 'zustand';
import { io, type Socket } from 'socket.io-client';
import { api, getValidAccessToken } from '../lib/api-client';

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
  /** Live rider position during an active trip (rider:location socket event). */
  riderLocation: { lat: number; lng: number; heading?: number } | null;
  /** Epoch ms when the current offer expires, derived from offer.timeout. */
  offerExpiresAt: number | null;
  /** Last backend-rejected status transition (e.g. DRIVER_SUSPENDED), for UI display. */
  statusRejection: { status: string; reason: string } | null;
  setStatus: (s: 'ONLINE' | 'OFFLINE') => Promise<void>;
  /** Returns true when the offer was accepted, false when it had expired. */
  acceptOffer: () => boolean;
  declineOffer: () => void;
  /** Respond to a fare offer: ACCEPT (offered amount) or COUNTER (own price). */
  respondToNegotiation: (offerId: string, type: 'ACCEPT' | 'COUNTER', amount?: number) => Promise<void>;
  clearStatusRejection: () => void;
}

export const DEFAULT_OFFER_TIMEOUT_MS = 30_000;

/** Resolve the offer's lifetime from the backend's `timeout` field (ms). */
function offerTimeoutMs(payload: unknown): number {
  const raw = (payload as { timeout?: unknown } | null)?.timeout;
  const ms = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN;
  return Number.isFinite(ms) && ms > 0 ? ms : DEFAULT_OFFER_TIMEOUT_MS;
}

export const useDriverStore = create<DriverState>()((set) => ({
  status: 'OFFLINE',
  currentOffer: null,
  offerExpiresAt: null,
  negotiationOffer: null,
  chosenTripId: null,
  riderLocation: null,
  statusRejection: null,

  setStatus: async (next: 'ONLINE' | 'OFFLINE') => {
    set(next === 'OFFLINE' ? { status: next, riderLocation: null } : { status: next });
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
    const { currentOffer, offerExpiresAt } = useDriverStore.getState();
    // RT-03: never accept an offer whose window has lapsed.
    if (!currentOffer || (offerExpiresAt !== null && Date.now() >= offerExpiresAt)) {
      useDriverStore.setState({ currentOffer: null, offerExpiresAt: null });
      return false;
    }
    // Emit the socket accept (matching worker's offer channel) AND fire the
    // authoritative REST accept so the assignment finalizes even if the
    // worker's pub/sub offer channel has already lapsed. Fire-and-forget.
    driverSocket().emit('trip:accept', (currentOffer ?? {}) as object);
    const tripId = currentOffer?.tripId ?? currentOffer?.id;
    if (tripId) {
      void api.post(`/api/v1/trips/${tripId}/accept`).catch(() => undefined);
    }
    useDriverStore.setState({ currentOffer: null, offerExpiresAt: null });
    return true;
  },

  declineOffer: () => {
    const { currentOffer } = useDriverStore.getState();
    // Include tripId so the backend can publish the decline to the correct offer channel;
    // id-keyed offers are also accepted by older emitters.
    driverSocket().emit('trip:decline', { tripId: currentOffer?.tripId ?? currentOffer?.id });
    useDriverStore.setState({ currentOffer: null, offerExpiresAt: null });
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

  clearStatusRejection: () => useDriverStore.setState({ statusRejection: null }),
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
      // Handshake auth is re-evaluated on EVERY (re)connect attempt, so a
      // token that expired while the app sat idle is refreshed instead of
      // being retried forever (driver invisible while the UI shows online).
      auth: (cb: (data: { token: string }) => void) => {
        void getValidAccessToken().then((token) => cb({ token }));
      },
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
  _lastLocation = null;
}

/** Stream the driver's position to the backend (Redis GEO set for matching). */
let _lastLocation: { lat: number; lng: number; heading?: number } | null = null;

/**
 * Re-initialize the driver socket from the headless location task (fresh JS
 * runtime after process death, where the root layout never ran). The socket is
 * created with autoConnect:false, so without this it never connects and no
 * `driver:location` is emitted. Re-emits the last real fix on connect.
 */
export async function initHeadlessDriverSocket(): Promise<void> {
  await initDriverSocket();
  if (_lastLocation && driverSocket().connected) {
    driverSocket().emit('driver:location', _lastLocation);
  }
}

export function reportDriverLocation(lat: number, lng: number, heading?: number): void {
  const payload = heading != null && Number.isFinite(heading) ? { lat, lng, heading } : { lat, lng };
  _lastLocation = payload;
  const socket = driverSocket();
  if (socket.connected) {
    socket.emit('driver:location', payload);
  } else {
    // Headless/background restart: reconnect with a refreshed JWT and stream
    // this fix so the driver remains visible to matching.
    void initHeadlessDriverSocket().then(() => {
      if (socket.connected) socket.emit('driver:location', payload);
    });
  }
}

/**
 * Realtime lifecycle fallback (2026-09-04): advance a trip's status over the
 * driver socket when the REST path is unavailable (e.g. dev-only sim-advance
 * missing from the deployed backend). Returns true if emitted.
 */
export function emitTripStatusUpdate(tripId: string, status: string): boolean {
  const socket = driverSocket();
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
  const socket = driverSocket();
  // Handshake auth comes from the auth callback in driverSocket(), which
  // refreshes the access token whenever it is missing or about to expire.
  socket.connect();

  const onConnect = async () => {
    const { status } = useDriverStore.getState();
    // Do NOT emit a cold-start OFFLINE: the store defaults to OFFLINE before
    // the persisted profile status is loaded, and emitting it here wipes the
    // Redis GEO entry and marks the DB profile OFFLINE — making an ONLINE
    // driver invisible to matching ("driver not found") after every restart.
    if (status !== 'OFFLINE') {
      socket.emit('driver:status', { status });
    }
    // Re-register position on every (re)connect: after a reconnect or a
    // headless restart the server-side GEO entry may have expired while the
    // UI still shows ONLINE. Without this the driver is invisible to matching.
    if (_lastLocation) {
      socket.emit('driver:location', _lastLocation);
    }
  };

  const onOffer = (payload: unknown) => {
    if (payload && typeof payload === 'object') {
      useDriverStore.setState({
        currentOffer: payload as DriverOffer,
        offerExpiresAt: Date.now() + offerTimeoutMs(payload),
      });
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

  // Live rider position (2 s stream while a trip is active) so the driver
  // dashboard can show exactly where the rider is, even while moving.
  const onRiderLocation = (payload: unknown) => {
    if (!payload || typeof payload !== 'object') return;
    const { lat, lng, heading } = payload as { lat?: number; lng?: number; heading?: number };
    if (typeof lat !== 'number' || typeof lng !== 'number') return;
    useDriverStore.setState({
      riderLocation: typeof heading === 'number' ? { lat, lng, heading } : { lat, lng },
    });
  };

  // Backend rejected an optimistic status change (e.g. DRIVER_SUSPENDED when
  // trying to go online). Roll back the local status and expose the reason.
  const onStatusRejected = (payload: unknown) => {
    const body = (payload ?? {}) as { status?: string; reason?: string };
    const reason = body.reason ?? 'STATUS_REJECTED';
    useDriverStore.setState({
      status: 'OFFLINE',
      riderLocation: null,
      statusRejection: { status: body.status ?? 'ONLINE', reason },
    });
  };

  socket.on('connect', onConnect);
  socket.on('trip:offer', onOffer);
  socket.on('negotiation:offer', onNegotiationOffer);
  socket.on('negotiation:chosen', onNegotiationChosen);
  socket.on('negotiation:expired', onNegotiationExpired);
  socket.on('rider:location', onRiderLocation);
  socket.on('driver:status:rejected', onStatusRejected);

  return () => {
    socket.off('connect', onConnect);
    socket.off('trip:offer', onOffer);
    socket.off('negotiation:offer', onNegotiationOffer);
    socket.off('negotiation:chosen', onNegotiationChosen);
    socket.off('negotiation:expired', onNegotiationExpired);
    socket.off('rider:location', onRiderLocation);
    socket.off('driver:status:rejected', onStatusRejected);
  };
}

/**
 * RT-03: clear an offer when its timeout elapses so the stale offer card
 * disappears from the dashboard/incoming-request screens. Returns a cleanup
 * function; call once from the root layout after `initDriverSocket()`.
 */
export function startOfferExpiryWatcher(): () => void {
  const check = () => {
    const { currentOffer, offerExpiresAt } = useDriverStore.getState();
    if (currentOffer && offerExpiresAt !== null && Date.now() >= offerExpiresAt) {
      useDriverStore.setState({ currentOffer: null, offerExpiresAt: null });
    }
  };
  const timer = setInterval(check, 500);
  return () => clearInterval(timer);
}
