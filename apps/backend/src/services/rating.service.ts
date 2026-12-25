/**
 * rating.service.ts — recency-weighted trust signal.
 *
 * A lifetime average lets years-old history dominate a driver's current score:
 * one bad first week can never be recovered, while a recent safety problem can
 * be hidden by a long clean record. This service computes an exponential
 * half-life average alongside the existing arithmetic average, so callers can
 * adopt the stronger signal without breaking old clients.
 *
 * Formula: weight_i = 0.5 ^ (ageDays_i / halfLifeDays)
 *          weighted = sum(score_i * weight_i) / sum(weight_i)
 *
 * The function is pure and deterministic when `now` is supplied, which makes
 * the policy testable without a database or clock mutation.
 */

export interface RatingLike {
  score: number;
  createdAt: Date | string | number;
}

export interface RatingSummaryOptions {
  now?: Date | number;
  halfLifeDays?: number;
}

export interface RatingSummary {
  /** Existing arithmetic mean, rounded to 2 decimals. */
  avgRating: number;
  /** Recency-weighted mean, rounded to 2 decimals. */
  weightedRating: number;
  totalRatings: number;
  halfLifeDays: number;
}

const DEFAULT_HALF_LIFE_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

function toTimestamp(value: Date | string | number): number | null {
  const timestamp = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(timestamp) ? timestamp : null;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Compute both averages from the same set of ratings.
 * Invalid scores/dates are ignored rather than allowed to poison the aggregate.
 */
export function summarizeRatings(
  ratings: readonly RatingLike[],
  options: RatingSummaryOptions = {},
): RatingSummary {
  const halfLifeDays =
    options.halfLifeDays !== undefined && Number.isFinite(options.halfLifeDays) && options.halfLifeDays > 0
      ? options.halfLifeDays
      : DEFAULT_HALF_LIFE_DAYS;
  const requestedNow = options.now === undefined
    ? Date.now()
    : options.now instanceof Date
      ? options.now.getTime()
      : options.now;
  const nowMs = Number.isFinite(requestedNow) ? requestedNow : Date.now();

  let scoreSum = 0;
  let weightedScoreSum = 0;
  let weightSum = 0;
  let count = 0;

  for (const rating of ratings) {
    if (!Number.isFinite(rating.score) || rating.score < 1 || rating.score > 5) continue;
    const createdAt = toTimestamp(rating.createdAt);
    if (createdAt === null) continue;

    // A clock-skewed future timestamp is treated as brand new, not as a
    // negative age that would amplify it above every other rating.
    const ageDays = Math.max(0, nowMs - createdAt) / DAY_MS;
    const weight = 0.5 ** (ageDays / halfLifeDays);

    scoreSum += rating.score;
    weightedScoreSum += rating.score * weight;
    weightSum += weight;
    count += 1;
  }

  if (count === 0) {
    return { avgRating: 0, weightedRating: 0, totalRatings: 0, halfLifeDays };
  }

  return {
    avgRating: round(scoreSum / count),
    weightedRating: round(weightedScoreSum / weightSum),
    totalRatings: count,
    halfLifeDays,
  };
}
