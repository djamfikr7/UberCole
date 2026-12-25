/** Minimum advance booking: 60 minutes. */
export const SCHEDULE_MIN_LEAD_MS = 60 * 60 * 1000;
/** Maximum advance booking: 7 days. */
export const SCHEDULE_MAX_AHEAD_MS = 7 * 24 * 60 * 60 * 1000;
/** Matching starts this long before pickup. */
export const MATCH_LEAD_MS = 15 * 60 * 1000;

export type ScheduleError = 'SCHEDULE_INVALID' | 'SCHEDULE_TOO_SOON' | 'SCHEDULE_TOO_FAR';

/** Null when the pickup time is bookable, else the error code. */
export function validateScheduledFor(at: Date, nowMs: number): ScheduleError | null {
  const t = at.getTime();
  if (!Number.isFinite(t)) return 'SCHEDULE_INVALID';
  const diff = t - nowMs;
  if (diff < SCHEDULE_MIN_LEAD_MS) return 'SCHEDULE_TOO_SOON';
  if (diff > SCHEDULE_MAX_AHEAD_MS) return 'SCHEDULE_TOO_FAR';
  return null;
}

/** Milliseconds until matching should start (pickup minus lead). Assumes validated. */
export function computeMatchDelayMs(at: Date, nowMs: number): number {
  return Math.max(0, at.getTime() - nowMs - MATCH_LEAD_MS);
}

/** True when pickup is within the match-lead window → run immediate flow. */
export function isWithinMatchLead(at: Date, nowMs: number): boolean {
  return at.getTime() - nowMs <= MATCH_LEAD_MS;
}
