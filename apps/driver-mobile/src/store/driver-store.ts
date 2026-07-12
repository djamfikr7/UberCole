import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import { io, Socket } from 'socket.io-client';

const SOCKET_URL = (process.env.EXPO_PUBLIC_SOCKET_URL as string) || 'http://localhost:3002';

interface DriverState {
  status: 'ONLINE' | 'OFFLINE' | 'BUSY';
  currentOffer: any | null;
  setStatus: (s: 'ONLINE' | 'OFFLINE') => Promise<void>;
  acceptOffer: () => void;
  declineOffer: () => void;
}

let socket: Socket | null = null;

async function getSocket(): Promise<Socket> {
  if (socket) return socket;
  const token = (await SecureStore.getItemAsync('driver_access_token')) ?? '';
  socket = io(SOCKET_URL, { auth: { token }, transports: ['websocket'] });
  return socket;
}

export const useDriverStore = create<DriverState>((set, get) => ({
  status: 'OFFLINE',
  currentOffer: null,

  async setStatus(s) {
    const sock = await getSocket();
    sock.emit('driver:status', s);
    set({ status: s });
  },

  acceptOffer() {
    const offer = get().currentOffer;
    if (offer?.tripId) {
      // Server expects {tripId, action: 'accept'/'reject'} via WS
      getSocket().then((s) => s.emit('trip:offer:response', { tripId: offer.tripId, action: 'accept' }));
    }
    set({ status: 'BUSY', currentOffer: null });
  },

  declineOffer() {
    const offer = get().currentOffer;
    if (offer?.tripId) {
      getSocket().then((s) => s.emit('trip:offer:response', { tripId: offer.tripId, action: 'reject' }));
    }
    set({ currentOffer: null });
  },
}));
