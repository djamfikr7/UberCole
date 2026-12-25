import type { Socket } from 'socket.io-client';
import { driverSocket } from './driver-store';

/** Typed accessor for the shared driver socket singleton. */
export function getDriverSocket(): Socket {
  return driverSocket();
}
