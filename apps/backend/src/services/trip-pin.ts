import { randomInt } from 'node:crypto';

/** Max wrong-PIN attempts before lockout. */
export const PIN_MAX_ATTEMPTS = 5;

/** Crypto-random 4-digit pickup PIN. */
export function generateStartPin(): string {
  return String(randomInt(1000, 10_000));
}

/** True for exactly 4 ASCII digits. */
export function isPinFormat(pin: unknown): boolean {
  return typeof pin === 'string' && /^\d{4}$/.test(pin);
}

/** False once attempts reach the lockout threshold. */
export function canAttemptPin(attempts: number): boolean {
  return attempts < PIN_MAX_ATTEMPTS;
}

export interface PinViewer {
  role: string;
  userId: string;
}

/**
 * Returns the trip with startPin nulled unless the viewer may see it:
 * the owning rider from MATCHED on, or ADMIN/DISPATCHER support roles.
 * Drivers NEVER receive the PIN through this helper.
 */
export function redactStartPin<T extends { riderId: string; status: string; startPin?: string | null }>(
  trip: T,
  viewer: PinViewer,
): T {
  const revealed =
    (viewer.role === 'RIDER' && trip.riderId === viewer.userId && trip.status !== 'REQUESTED' && trip.status !== 'MATCHING') ||
    viewer.role === 'ADMIN' ||
    viewer.role === 'DISPATCHER';
  if (revealed) return trip;
  return { ...trip, startPin: null };
}
