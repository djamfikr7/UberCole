/**
 * trip-status.ts — canonical trip-status definitions (audit 2026-09-16 C4/C5).
 *
 * Four consoles previously disagreed on what "active" means. Every
 * active-status query (admin stats/analytics, dispatch metrics, trip list
 * `?status=active`, guards) MUST use ACTIVE_TRIP_STATUSES so KPIs reconcile.
 * Staleness is separate from status: a non-terminal trip with no movement for
 * 24h is stale (see the stale-state reaper) and drops out of "currently
 * active" KPIs. SCHEDULED trips are active until their pickup window passes.
 */

/** All non-terminal trip statuses (Prisma TripStatus subset). */
export const ACTIVE_TRIP_STATUSES = [
  'REQUESTED',
  'MATCHING',
  'SCHEDULED',
  'MATCHED',
  'DRIVER_ARRIVING',
  'ARRIVED',
  'IN_PROGRESS',
] as const;

/**
 * Live (in-flight) trips — every active status EXCEPT `SCHEDULED` (T-05).
 *
 * A scheduled ride is a future booking, not a trip happening now: it must not
 * appear in `?status=active` lists (rider home rehydrate, driver active-trip
 * polling, "active trips" KPIs) and must not block an immediate request.
 * `SCHEDULED` rows are queried explicitly with `?status=SCHEDULED`.
 */
export const IN_FLIGHT_TRIP_STATUSES = [
  'REQUESTED',
  'MATCHING',
  'MATCHED',
  'DRIVER_ARRIVING',
  'ARRIVED',
  'IN_PROGRESS',
] as const;

/** Non-terminal non-SCHEDULED trips older than this are stale, not active. */
export const STALE_ACTIVE_AFTER_MS = 24 * 60 * 60 * 1000;

export function isTripActiveStatus(status: string): boolean {
  return (ACTIVE_TRIP_STATUSES as readonly string[]).includes(status);
}

/** Lower bound for "currently active" KPI windows (non-SCHEDULED legs). */
export function activeSince(): Date {
  return new Date(Date.now() - STALE_ACTIVE_AFTER_MS);
}
