import { create } from 'zustand';
import { Platform, ToastAndroid } from 'react-native';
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

/** Monotonic rank of trip statuses used to reject stale realtime events. */
export const TRIP_STATUS_ORDER: Record<string, number> = {
  MATCHING: 0,
  MATCHED: 1,
  DRIVER_ARRIVING: 2,
  ARRIVED: 3,
  IN_PROGRESS: 4,
  COMPLETED: 5,
  CANCELLED_BY_RIDER: 6,
  CANCELLED_BY_DRIVER: 6,
  CANCELLED_BY_SYSTEM: 6,
  NO_DRIVER_FOUND: 6,
};

export type ServerStatusOverride = { tripId: string; status: string; timestamp?: number | undefined };
export type SocketErrorInfo = { event?: string | undefined; error: string; message?: string | undefined; at: number };
export interface PendingCashPayment {
  id: string;
  status?: string;
  trip?: { id?: string; fareEstimate?: string | number | null; fareFinal?: string | number | null; pickupAddress?: string; destinationAddress?: string } | null;
  [field: string]: unknown;
}

interface DriverState {
  status: 'ONLINE' | 'OFFLINE' | 'BUSY' | 'ON_TRIP';
  currentOffer: DriverOffer | null;
  /** Fare-bargaining offer awaiting a driver response. */
  negotiationOffer: NegotiationOfferPayload | null;
  /** Set when the rider picks this driver (negotiation:chosen) — carries the tripId. */
  chosenTripId: string | null;
  /** Trip id whose offer was accepted and awaits the server's assignment ack. */
  acceptingOfferTripId: string | null;
  /** Live rider position during an active trip (rider:location socket event). */
  riderLocation: { lat: number; lng: number; heading?: number } | null;
  /** Epoch ms when the current offer expires, derived from offer.timeout. */
  offerExpiresAt: number | null;
  /** Pending unconfirmed cash payments surfaced by /payments/pending. */
  pendingPayments: PendingCashPayment[];
  /** Last backend-rejected status transition (e.g. DRIVER_SUSPENDED), for UI display. */
  statusRejection: { status: string; reason: string } | null;
  /** Trip id whose `trip:{id}` room the main socket has joined. */
  activeTripId: string | null;
  /** Authoritative status pushed by the backend for the active trip. */
  serverStatusOverride: ServerStatusOverride | null;
  /** Last `trip:error` emitted by the backend (e.g. OFFER_LOST / FORBIDDEN). */
  socketError: SocketErrorInfo | null;
  /** True when the access token could not be refreshed (session expired). */
  sessionExpired: boolean;
  setStatus: (s: 'ONLINE' | 'OFFLINE' | 'ON_TRIP') => Promise<void>;
  /** Returns true when the offer was accepted, false when it had expired. */
  acceptOffer: () => boolean;
  declineOffer: () => void;
  /** Respond to a fare offer: ACCEPT (offered amount) or COUNTER (own price). */
  respondToNegotiation: (offerId: string, type: 'ACCEPT' | 'COUNTER', amount?: number) => Promise<void>;
  /** Clear a fare-bargaining offer without a server decline endpoint. */
  declineNegotiation: () => void;
  /** Join `trip:{tripId}` on the main socket (idempotent). Pass null to leave. */
  setActiveTripId: (tripId: string | null) => void;
  clearStatusRejection: () => void;
  clearSocketError: () => void;
  setSessionExpired: (expired: boolean) => void;
}

export const DEFAULT_OFFER_TIMEOUT_MS = 30_000;
/** Grace window to wait for the server's match:found / assignment ack. */
const ACCEPT_ACK_MS = 1200;

/** Resolve the offer's lifetime from the backend's `timeout` field (ms). */
function offerTimeoutMs(payload: unknown): number {
  const raw = (payload as { timeout?: unknown } | null)?.timeout;
  const ms = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN;
  return Number.isFinite(ms) && ms > 0 ? ms : DEFAULT_OFFER_TIMEOUT_MS;
}

export const useDriverStore = create<DriverState>()((set, get) => {
  const store: DriverState = {
    status: 'OFFLINE',
  currentOffer: null,
  offerExpiresAt: null,
  pendingPayments: [],
  negotiationOffer: null,
  chosenTripId: null,
  acceptingOfferTripId: null,
  riderLocation: null,
  statusRejection: null,
  activeTripId: null,
  serverStatusOverride: null,
  socketError: null,
  sessionExpired: false,

  setStatus: async (next: 'ONLINE' | 'OFFLINE' | 'ON_TRIP') => {
    set(
      next === 'OFFLINE'
        ? {
            status: next,
            riderLocation: null,
            currentOffer: null,
            offerExpiresAt: null,
            negotiationOffer: null,
            chosenTripId: null,
            statusRejection: null,
          }
        : { status: next }
    );
    // Only emit the status socket command on an explicit availability change.
    // Reconnect/foreground re-emission is handled by syncDriverStatusFromServer
    // (which reconciles local status with the authoritative DB state first).
    const socket = driverSocket();
    // Emit immediately when already connected. The single 'connect' listener
    // registered in initDriverSocket re-emits the CURRENT status after every
    // (re)connect — no per-call listener here (avoids listener leaks and
    // stale status emissions).
    if (socket.connected && (next === 'ONLINE' || next === 'OFFLINE')) {
      socket.emit('driver:status', { status: next });
    }
  },

  acceptOffer: () => {
    const { currentOffer, offerExpiresAt } = get();
    // RT-03: never accept an offer whose window has lapsed.
    if (!currentOffer || (offerExpiresAt !== null && Date.now() >= offerExpiresAt)) {
      useDriverStore.setState({ currentOffer: null, offerExpiresAt: null });
      return false;
    }
    const tripId = currentOffer.tripId ?? currentOffer.id;
    if (typeof tripId !== 'string' || !tripId) {
      useDriverStore.setState({ currentOffer: null, offerExpiresAt: null });
      return false;
    }
    // F05: keep currentOffer visible until the server confirms the match
    // (match:found / trip:status MATCHED) or the short ack window elapses.
    // The backend socket handler requires `{ tripId }` — never the full offer.
    driverSocket().emit('trip:accept', { tripId });
    // Idempotent REST backup (publishes to the same offer channel).
    void api.post(`/api/v1/trips/${tripId}/accept`).catch(() => undefined);
    useDriverStore.setState({ acceptingOfferTripId: tripId });
    setTimeout(() => {
      const state = get();
      if (state.acceptingOfferTripId === tripId) {
        useDriverStore.setState({ acceptingOfferTripId: null, currentOffer: null, offerExpiresAt: null });
      } else if (state.currentOffer?.tripId === tripId || state.currentOffer?.id === tripId) {
        useDriverStore.setState({ currentOffer: null, offerExpiresAt: null });
      }
    }, ACCEPT_ACK_MS);
    return true;
  },

  declineOffer: () => {
    const { currentOffer } = get();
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

  declineNegotiation: () => {
    // The backend has no driver-decline endpoint for negotiation offers;
    // drop the local card so it does not become a zombie (F14).
    useDriverStore.setState({ negotiationOffer: null });
  },

  setActiveTripId: (tripId) => {
    const state = get();
    if (state.activeTripId === tripId) return;
    const socket = driverSocket();
    if (state.activeTripId) socket.emit('trip:leave', state.activeTripId);
    if (tripId) socket.emit('trip:join', tripId);
    set({
      activeTripId: tripId,
      ...(tripId
        ? {}
        : { riderLocation: null, serverStatusOverride: null }),
    });
  },

  clearStatusRejection: () => useDriverStore.setState({ statusRejection: null }),
  clearSocketError: () => useDriverStore.setState({ socketError: null }),
  setSessionExpired: (expired) => useDriverStore.setState({ sessionExpired: expired }),
  };
  return store;
});

// Module-scoped socket — created once on first import (or after logout).
let _socket: Socket | null = null;
// F12: guard listener registration so repeated initDriverSocket() calls from
// auth.ts, _layout.tsx and background-location.ts never stack listeners.
let _initialized = false;
let _cleanupListeners: (() => void) | null = null;

export function driverSocket(): Socket {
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
      // being retried forever (driver invisible while the UI shows ONLINE).
      auth: (cb: (data: { token: string }) => void) => {
        void getValidAccessToken()
          .then((token) => {
            useDriverStore.getState().setSessionExpired(false);
            cb({ token });
          })
          .catch(() => {
            useDriverStore.getState().setSessionExpired(true);
            _socket?.disconnect();
            cb({ token: '' });
          });
      },
      // Exponential reconnect backoff (default delay 1s, ×2 per attempt)
      // capped at 10s, unbounded attempts: a driver app must NEVER stop
      // trying (a capped count left backgrounded drivers permanently
      // disconnected → "unavailable while toggled online", 2026-09-04).
      reconnectionDelayMax: 10000,
    });
    // A brand-new socket has no listeners registered yet.
    _initialized = false;
    _cleanupListeners = null;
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
    _cleanupListeners?.();
    _socket.removeAllListeners();
    _socket.disconnect();
    _socket = null;
  }
  _initialized = false;
  _cleanupListeners = null;
  _lastLocation = null;
}

/** Stream the driver's position to the backend (Redis GEO set for matching). */
let _lastLocation: { lat: number; lng: number; heading?: number } | null = null;

/**
 * F06: poll unconfirmed cash payments so a driver who left the completed
 * screen can still collect & confirm cash from the dashboard.
 */
export async function loadPendingPayments(): Promise<PendingCashPayment[]> {
  interface PendingResponse {
    pendingPayments?: PendingCashPayment[];
    count?: number;
  }
  const res = await api
    .get<PendingResponse>('/api/v1/payments/pending')
    .catch(() => api.get<PendingResponse>('/api/v1/drivers/me/pending-payments').catch(() => null));
  const list = Array.isArray(res?.pendingPayments) ? res.pendingPayments : [];
  useDriverStore.setState({ pendingPayments: list });
  return list;
}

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
    // this fix so the driver remains visible to matching. initDriverSocket is
    // listener-guarded, so repeated GPS fixes never stack listeners.
    void initHeadlessDriverSocket().then(() => {
      if (socket.connected) socket.emit('driver:location', payload);
    });
  }
}

/**
 * Realtime lifecycle fallback: advance a trip's status over the driver socket
 * when the REST path is unavailable. Returns true if emitted.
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
 * Reconcile local availability with the authoritative DB status before
 * re-emitting `driver:status` on a socket reconnect or foreground resume.
 * Without this, a cold-start OFFLINE store causes a redundant OFFLINE command
 * that wipes an ONLINE driver's GEO entry and status after every restart.
 */
export async function syncDriverStatusFromServer(): Promise<void> {
  try {
    const res = await api.get<{ driver?: { status?: string } }>('/api/v1/drivers/me');
    const serverStatus = res?.driver?.status;
    if (
      serverStatus === 'ONLINE' ||
      serverStatus === 'OFFLINE' ||
      serverStatus === 'ON_TRIP' ||
      serverStatus === 'BUSY'
    ) {
      const current = useDriverStore.getState();
      if (current.status !== serverStatus) {
        useDriverStore.setState({
          status: serverStatus,
          ...(serverStatus === 'OFFLINE' ? { riderLocation: null } : {}),
        });
      }
    }
  } catch {
    /* offline: keep last known status and let the next reconnect retry */
  }
}

/** Re-emit driver status/location after an AppState foreground resume. */
export function refreshDriverRealtimeState(): void {
  const socket = driverSocket();
  if (!socket.connected) return;
  void syncDriverStatusFromServer().then(() => {
    const { status, activeTripId } = useDriverStore.getState();
    if (status === 'ONLINE' || status === 'OFFLINE') socket.emit('driver:status', { status });
    if (_lastLocation) socket.emit('driver:location', _lastLocation);
    if (activeTripId) socket.emit('trip:join', activeTripId);
  });
}

/**
 * Attach Socket.IO listeners. Call once at app start (e.g. from the root layout).
 * Repeated calls are no-ops for listener registration (F12); only `connect()`
 * is called so a disconnected socket reconnects. Returns a cleanup function
 * for hot reload / unmount.
 */
export async function initDriverSocket(): Promise<() => void> {
  const socket = driverSocket();
  if (!_initialized) {
    _initialized = true;
    // Handshake auth comes from the auth callback in driverSocket(), which
    // refreshes the access token whenever it is missing or about to expire.
    const onConnect = async () => {
      await syncDriverStatusFromServer();
      const { status, activeTripId } = useDriverStore.getState();
      // Status re-emission is now idempotent on the backend (same status = no-op),
      // and syncDriverStatusFromServer ensures we never downgrade an ONLINE
      // driver to OFFLINE from a stale cold-start store.
      if (status === 'ONLINE' || status === 'OFFLINE') {
        socket.emit('driver:status', { status });
      }
      // Re-register position on every (re)connect: after a reconnect or a
      // headless restart the server-side GEO entry may have expired while the
      // UI still shows ONLINE. Without this the driver is invisible to matching.
      if (_lastLocation) {
        socket.emit('driver:location', _lastLocation);
      }
      // F01: rejoin `trip:{id}` so rider:location and trip:status resume.
      if (activeTripId) {
        socket.emit('trip:join', activeTripId);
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

    const onMatchFound = (payload: unknown) => {
      const tripId = (payload as { tripId?: string } | null)?.tripId;
      if (tripId) {
        useDriverStore.setState({
          currentOffer: null,
          offerExpiresAt: null,
          acceptingOfferTripId: null,
          chosenTripId: tripId,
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

    // F14: backend emits negotiation:expired to the rider room; also clear
    // the driver's card locally when it expires (offer.expiresAt or timeout).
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

    // F01: server-authoritative trip status (COMPLETED / CANCELLED_* / ARRIVED
    // / IN_PROGRESS / MATCHED). Only accept forward transitions for this trip.
    const onTripStatus = (payload: unknown) => {
      if (!payload || typeof payload !== 'object') return;
      const body = payload as { tripId?: string; status?: string; timestamp?: string };
      const tripId = body.tripId;
      const status = body.status;
      if (!tripId || !status) return;
      const state = useDriverStore.getState();
      if (state.activeTripId && state.activeTripId !== tripId) return;
      const existing = state.serverStatusOverride;
      if (
        existing?.tripId === tripId &&
        (TRIP_STATUS_ORDER[status] ?? 0) < (TRIP_STATUS_ORDER[existing.status] ?? 0)
      ) {
        return;
      }
      const terminal = status === 'COMPLETED' || status.startsWith('CANCELLED_');
      useDriverStore.setState({
        serverStatusOverride: {
          tripId,
          status,
          timestamp: body.timestamp ? Date.parse(body.timestamp) : undefined,
        },
        ...(status === 'MATCHED'
          ? { currentOffer: null, offerExpiresAt: null, acceptingOfferTripId: null }
          : {}),
        ...(terminal
          ? { riderLocation: null, negotiationOffer: null, chosenTripId: null, activeTripId: null }
          : {}),
        ...(status === 'OFFLINE' ? { status: 'OFFLINE' } : {}),
      });
    };

    // F01: expose backend socket refusals (OFFER_LOST, FORBIDDEN, INVALID_STATE).
    const onTripError = (payload: unknown) => {
      const body = (payload ?? {}) as { event?: string; error?: string; message?: string };
      const error = body.error ?? body.message ?? 'SOCKET_ERROR';
      useDriverStore.setState({
        socketError: { event: body.event, error, message: body.message, at: Date.now() },
        ...(body.event === 'trip:accept' || error === 'OFFER_LOST'
          ? { currentOffer: null, offerExpiresAt: null, acceptingOfferTripId: null }
          : {}),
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

    const onConnectError = () => {
      // Leave sessionExpired to the auth callback (which knows whether refresh
      // failed); a transient network error must not force a sign-out.
      void useDriverStore.getState();
    };

    // RT-01 (client): foreground notification listener so push payloads that
    // arrive while the app is open also update the UI (toast + payment refresh).
    const onNotification = (n: { title?: string; body?: string; type?: string }) => {
      if (Platform.OS === 'android' && n.title) {
        ToastAndroid.show(`${n.title}${n.body ? `: ${n.body}` : ''}`, ToastAndroid.SHORT);
      }
      if (n.type === 'PAYMENT_CONFIRMED' || n.type === 'TRIP_COMPLETED') {
        void loadPendingPayments().catch(() => undefined);
      }
    };

    socket.on('connect', onConnect);
    socket.on('connect_error', onConnectError);
    socket.on('notification:new', onNotification);
    socket.on('trip:offer', onOffer);
    socket.on('match:found', onMatchFound);
    socket.on('negotiation:offer', onNegotiationOffer);
    socket.on('negotiation:chosen', onNegotiationChosen);
    socket.on('negotiation:expired', onNegotiationExpired);
    socket.on('rider:location', onRiderLocation);
    socket.on('trip:status', onTripStatus);
    socket.on('trip:error', onTripError);
    socket.on('driver:status:rejected', onStatusRejected);

    _cleanupListeners = () => {
      socket.off('connect', onConnect);
      socket.off('connect_error', onConnectError);
      socket.off('notification:new', onNotification);
      socket.off('trip:offer', onOffer);
      socket.off('match:found', onMatchFound);
      socket.off('negotiation:offer', onNegotiationOffer);
      socket.off('negotiation:chosen', onNegotiationChosen);
      socket.off('negotiation:expired', onNegotiationExpired);
      socket.off('rider:location', onRiderLocation);
      socket.off('trip:status', onTripStatus);
      socket.off('trip:error', onTripError);
      socket.off('driver:status:rejected', onStatusRejected);
    };
  }

  socket.connect();
  return () => {
    // Hot reload / layout unmount: keep the singleton socket alive (other
    // modules share it) but do NOT tear down listeners registered for the app.
  };
}

/**
 * RT-03: clear an offer when its timeout elapses so the stale offer card
 * disappears from the dashboard/incoming-request screens. Returns a cleanup
 * function; call once from the root layout after `initDriverSocket()`.
 */
export function startOfferExpiryWatcher(): () => void {
  const check = () => {
    const { currentOffer, offerExpiresAt, negotiationOffer } = useDriverStore.getState();
    if (currentOffer && offerExpiresAt !== null && Date.now() >= offerExpiresAt) {
      useDriverStore.setState({ currentOffer: null, offerExpiresAt: null });
    }
    if (negotiationOffer?.expiresAt && Date.now() >= Date.parse(negotiationOffer.expiresAt)) {
      useDriverStore.setState({ negotiationOffer: null });
    }
  };
  const timer = setInterval(check, 500);
  return () => clearInterval(timer);
}
