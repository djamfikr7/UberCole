import type { Socket } from 'socket.io-client';
import { io } from 'socket.io-client';

const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL || (typeof window !== 'undefined' ? window.location.origin : '');

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    socket = io(SOCKET_URL, {
      auth: (cb) => {
        cb({ token: typeof window !== 'undefined' ? localStorage.getItem('dispatcher_access_token') : '' });
      },
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionDelay: 1000,
      // Cap exponential reconnect backoff and bound attempts — stop hammering
      // a dead server forever.
      reconnectionDelayMax: 10000,
      reconnectionAttempts: 20,
    });
  }
  return socket;
}

export function updateSocketAuth(token: string) {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
  if (typeof window !== 'undefined') {
    localStorage.setItem('dispatcher_access_token', token);
  }
  // Re-init socket with the new token instead of waiting for the next localStorage read.
  socket = io(SOCKET_URL, {
    auth: (cb) => {
      cb({ token: typeof window !== 'undefined' ? localStorage.getItem('dispatcher_access_token') : token });
    },
    transports: ['websocket', 'polling'],
    autoConnect: true,
    reconnection: true,
    reconnectionDelay: 1000,
    // Cap exponential reconnect backoff and bound attempts — stop hammering
    // a dead server forever.
    reconnectionDelayMax: 10000,
    reconnectionAttempts: 20,
  });
}
