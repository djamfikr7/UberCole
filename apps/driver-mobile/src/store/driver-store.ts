import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import { io, type Socket } from 'socket.io-client';

const SOCKET_URL =
  (process.env.EXPO_PUBLIC_SOCKET_URL as string | undefined) ?? 'http://localhost:3002';

export interface DriverOffer {
  id?: string;
  tripId?: string;
  pickupAddress?: string;
  destinationAddress?: string;
  fare?: number;
  /** Indexed access lets the consumer read additional fields at runtime. */
  [field: string]: unknown;
}

interface DriverState {
  status: 'ONLINE' | 'OFFLINE' | 'BUSY';
  currentOffer: DriverOffer | null;
  setStatus: (s: 'ONLINE' | 'OFFLINE') => Promise<void>;
  acceptOffer: () => void;
  declineOffer: () => void;
}

export const useDriverStore = create<DriverState>()((set) => ({
  status: 'OFFLINE',
  currentOffer: null,

  setStatus: async (next: 'ONLINE' | 'OFFLINE') => {
    set({ status: next });
    const socket = driverSocket();
    socket.on('connect', () => {
      socket.emit('driver:status', { status: next });
    });
  },

  acceptOffer: () => {
    const { currentOffer } = useDriverStore.getState();
    driverSocket().emit('trip:accept', (currentOffer ?? {}) as object);
    useDriverStore.setState({ currentOffer: null });
  },

  declineOffer: () => {
    const { currentOffer } = useDriverStore.getState();
    // Include tripId so the backend can publish the decline to the correct offer channel
    driverSocket().emit('trip:decline', { tripId: currentOffer?.tripId });
    useDriverStore.setState({ currentOffer: null });
  },
}));

// Module-scoped socket — created once on first import.
let _socket: Socket | null = null;
function driverSocket(): Socket {
  if (!_socket) {
    _socket = io(SOCKET_URL, { transports: ['websocket'] });
  }
  return _socket;
}

/**
 * Attach Socket.IO listeners. Call once at app start (e.g. from the root layout).
 * Returns a cleanup function for hot reload / unmount.
 */
export function initDriverSocket(): () => void {
  const socket = driverSocket();

  const onConnect = async () => {
    const { status } = useDriverStore.getState();
    const accessToken = await SecureStore.getItemAsync('driver_access_token');
    socket.emit('auth', { token: accessToken ?? '' });
    socket.emit('driver:status', { status });
  };

  const onOffer = (payload: unknown) => {
    if (payload && typeof payload === 'object') {
      useDriverStore.setState({ currentOffer: payload as DriverOffer });
    }
  };

  const onStatus = (payload: unknown) => {
    if (payload && typeof payload === 'object') {
      useDriverStore.setState(payload as Partial<DriverState>);
    }
  };

  socket.on('connect', onConnect);
  socket.on('trip:offer', onOffer);
  socket.on('trip:status', onStatus);

  return () => {
    socket.off('connect', onConnect);
    socket.off('trip:offer', onOffer);
    socket.off('trip:status', onStatus);
  };
}
