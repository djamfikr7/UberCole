/**
 * trip-status.ts — monotonic rider phase mapping and status guard (F03).
 *
 * Server trip statuses are projected onto the rider store's coarse phases.
 * A delayed socket event, `match:found` refresh, or overlapping 3s poll must
 * never regress a rider's phase (e.g. COMPLETED → IN_PROGRESS, or
 * IN_PROGRESS → searching). Terminal phases are immutable and rank highest.
 *
 * Client-side render/guard helper only: every mutation is enforced
 * server-side by a conditional CAS + append-only TripEvent row.
 */

export type RiderPhase =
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

/** Canonical server TripStatus → rider phase. Unknown statuses are ignored. */
export function mapServerTripStatus(status: string): RiderPhase | null {
  switch (status) {
    case 'REQUESTED':
    case 'MATCHING':
      return 'searching';
    // T-05: a SCHEDULED ride is a future booking, not a live search. Mapping it
    // to 'searching' made the home screen show "finding a driver" for a ride
    // days away. Scheduled rides are surfaced by their own upcoming card.
    case 'SCHEDULED':
      return null;
    case 'MATCHED':
      return 'driver_matched';
    case 'DRIVER_ARRIVING':
      return 'driver_arriving';
    case 'ARRIVED':
      return 'arrived';
    case 'IN_PROGRESS':
      return 'in_progress';
    case 'COMPLETED':
      return 'completed';
    case 'NO_DRIVER_FOUND':
      return 'no_driver_found';
    case 'CANCELLED_BY_RIDER':
    case 'CANCELLED_BY_DRIVER':
    case 'CANCELLED_BY_SYSTEM':
      return 'cancelled';
    default:
      return null;
  }
}

/** Monotonic lifecycle rank. Terminal states are highest and equal. */
export const STATUS_RANK: Record<RiderPhase, number> = {
  idle: 0,
  estimating: 0,
  searching: 1,
  driver_matched: 2,
  driver_arriving: 3,
  arrived: 4,
  in_progress: 5,
  // Terminal states: immutable and above every active phase.
  completed: 100,
  no_driver_found: 100,
  cancelled: 100,
};

export const TERMINAL_RIDER_PHASES: readonly RiderPhase[] = [
  'completed',
  'no_driver_found',
  'cancelled',
];

export function isTerminalRiderPhase(phase: RiderPhase): boolean {
  return TERMINAL_RIDER_PHASES.includes(phase);
}

/**
 * True when `next` may replace `current` in the rider UI/store.
 *
 * - Terminal states are immutable (nothing can overwrite them, including
 *   another terminal state from a different trip status).
 * - No regression from in_progress/completed back to searching/matched.
 * - Equal ranks are allowed only for the same phase (idempotent updates).
 */
export function canAdvanceRiderPhase(current: RiderPhase, next: RiderPhase): boolean {
  if (isTerminalRiderPhase(current)) return false;
  if (STATUS_RANK[next] < STATUS_RANK[current]) return false;
  return true;
}
