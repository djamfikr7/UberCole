/**
 * Canonical Trip state machine (2026-12-25 State-Flow Audit §1).
 *
 * Client-side render/guard helper only: every transition is enforced
 * server-side by a conditional CAS (`UPDATE ... WHERE id=? AND status IN
 * (allowedFrom)`), an append-only TripEvent row, and realtime fan-out.
 * Never use these helpers to justify a direct DB write.
 */
import { TripStatus } from '@ubercole/types';

export const TERMINAL_TRIP_STATUSES: readonly TripStatus[] = [
  TripStatus.COMPLETED,
  TripStatus.CANCELLED_BY_RIDER,
  TripStatus.CANCELLED_BY_DRIVER,
  TripStatus.CANCELLED_BY_SYSTEM,
  TripStatus.NO_DRIVER_FOUND,
];

/** Valid forward transitions (from → allowed next states). */
export const VALID_TRIP_TRANSITIONS: Record<TripStatus, readonly TripStatus[]> = {
  [TripStatus.SCHEDULED]: [TripStatus.MATCHING, TripStatus.CANCELLED_BY_RIDER, TripStatus.CANCELLED_BY_SYSTEM],
  [TripStatus.REQUESTED]: [TripStatus.MATCHING, TripStatus.CANCELLED_BY_RIDER, TripStatus.CANCELLED_BY_SYSTEM],
  [TripStatus.MATCHING]: [TripStatus.MATCHED, TripStatus.NO_DRIVER_FOUND, TripStatus.CANCELLED_BY_RIDER, TripStatus.CANCELLED_BY_SYSTEM],
  [TripStatus.MATCHED]: [TripStatus.DRIVER_ARRIVING, TripStatus.ARRIVED, TripStatus.CANCELLED_BY_RIDER, TripStatus.CANCELLED_BY_DRIVER, TripStatus.CANCELLED_BY_SYSTEM],
  [TripStatus.DRIVER_ARRIVING]: [TripStatus.ARRIVED, TripStatus.CANCELLED_BY_RIDER, TripStatus.CANCELLED_BY_DRIVER, TripStatus.CANCELLED_BY_SYSTEM],
  [TripStatus.ARRIVED]: [TripStatus.IN_PROGRESS, TripStatus.CANCELLED_BY_RIDER, TripStatus.CANCELLED_BY_SYSTEM],
  [TripStatus.IN_PROGRESS]: [TripStatus.COMPLETED, TripStatus.CANCELLED_BY_SYSTEM],
  [TripStatus.COMPLETED]: [],
  [TripStatus.CANCELLED_BY_RIDER]: [],
  [TripStatus.CANCELLED_BY_DRIVER]: [],
  [TripStatus.CANCELLED_BY_SYSTEM]: [],
  [TripStatus.NO_DRIVER_FOUND]: [],
};

export function isTripTerminal(status: TripStatus | string): boolean {
  return (TERMINAL_TRIP_STATUSES as readonly string[]).includes(status);
}

/** True when `to` is a legal next state from `from` per the canonical machine. */
export function canTransitionTrip(from: TripStatus | string, to: TripStatus | string): boolean {
  const allowed = VALID_TRIP_TRANSITIONS[from as TripStatus];
  return allowed ? (allowed as readonly string[]).includes(to) : false;
}
