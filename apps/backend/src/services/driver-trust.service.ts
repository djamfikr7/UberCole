/**
 * driver-trust.service.ts — gradual trust & fraud management for drivers.
 *
 * Ladder (least → most severe):
 *   NORMAL → WATCH → WARNING → PROBATION → SUSPENSION_REVIEW → SUSPENDED
 *
 * The score is explainable: each component and each risk flag is returned so
 * the admin console can show *why* a driver is at a stage, not just a number.
 *
 * Enforcement is gradual:
 *   - WATCH / WARNING / PROBATION: recorded (audit) + surfaced to admins, the
 *     driver keeps working,
 *   - SUSPENSION_REVIEW: a TEMPORARY suspension is applied through the
 *     existing driver-suspension service (7 days),
 *   - repeat offenders escalate to PERMANENT after N temporary suspensions.
 *
 * Appeals: lifting a suspension stays an explicit admin action
 * (`liftSuspension`), so a driver can always be reinstated with a reason.
 */

import type { PrismaClient } from '@prisma/client';
import { applySuspension } from './driver-suspension.service.js';

// ─── Types ────────────────────────────────────────────────────

export type TrustStage =
  | 'NORMAL'
  | 'WATCH'
  | 'WARNING'
  | 'PROBATION'
  | 'SUSPENSION_REVIEW'
  | 'SUSPENDED';

export type RiskFlagCode =
  | 'FARE_FARMING'
  | 'SAME_PHONE_COLLUSION'
  | 'UNCONFIRMED_CASH'
  | 'HIGH_CANCELLATION'
  | 'LOW_RATING'
  | 'REPEATED_COMPLAINTS'
  | 'LATE_CONFIRMATIONS'
  | 'REPEAT_SUSPENSIONS';

export type FlagSeverity = 'LOW' | 'MEDIUM' | 'HIGH';

export interface RiskFlag {
  code: RiskFlagCode;
  severity: FlagSeverity;
  detail: string;
}

export interface DriverTrustSignals {
  ratingAvg: number;
  totalTrips: number;
  /** 0..1 */
  acceptanceRate: number;
  /** 0..1 */
  cancellationRate: number;
  unconfirmedPayments: number;
  lateConfirmations: number;
  complaintCount: number;
  priorSuspensions: number;
  flags: RiskFlag[];
}

export interface DriverTrustResult {
  /** 0 (untrustworthy) .. 100 (excellent) */
  score: number;
  stage: TrustStage;
  flags: RiskFlag[];
  /** Per-component contribution, for explainability. */
  components: Record<string, number>;
  recommendedAction:
    | 'NONE'
    | 'MONITOR'
    | 'WARN'
    | 'PROBATION_ONLY'
    | 'TEMPORARY_SUSPENSION'
    | 'PERMANENT_SUSPENSION';
  reasons: string[];
}

export interface DriverTrustScanRow extends DriverTrustResult {
  driverProfileId: string;
  userId: string;
  fullName: string;
  status: string;
  applied?: { suspensionId: string; type: 'TEMPORARY' | 'PERMANENT' } | null;
}

// ─── Tunables ────────────────────────────────────────────────

/** Below this many trips the score is softened (new-driver grace). */
export const GRACE_TRIPS = 10;
export const GRACE_MIN_SCORE = 60;

export const STAGE_THRESHOLDS = {
  watch: 75,
  warning: 60,
  probation: 45,
  review: 30,
} as const;

export const HIGH_FLAG_WEIGHT = 12;
export const MEDIUM_FLAG_WEIGHT = 6;
export const LOW_FLAG_WEIGHT = 2;

export const PERMANENT_AFTER_SUSPENSIONS = 3;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const round1 = (value: number): number => Math.round(value * 10) / 10;

// ─── Pure scoring ────────────────────────────────────────────

/**
 * Computes the trust score, stage and recommended action from signals.
 * Pure and deterministic: the whole ladder can be unit-tested without a DB.
 */
export function scoreDriverTrust(signals: DriverTrustSignals): DriverTrustResult {
  const reasons: string[] = [];
  const components: Record<string, number> = {};

  // Rating (30): 5.0 → 30, 3.0 → 12, 1.0 → 0.
  components.rating = round1(clamp((signals.ratingAvg - 1) / 4, 0, 1) * 30);

  // Acceptance (10): full credit at 80%+, zero at 20%.
  components.acceptance = round1(clamp((signals.acceptanceRate - 0.2) / 0.6, 0, 1) * 10);

  // Cancellation discipline (15): no credit at 40%+ cancellations.
  components.cancellation = round1(clamp(1 - signals.cancellationRate / 0.4, 0, 1) * 15);

  // Cash discipline (20): each unconfirmed cash payment −4, each late −1.
  components.cash =
    round1(clamp(20 - signals.unconfirmedPayments * 4 - signals.lateConfirmations, 0, 20));

  // Complaints (10): each complaint −2.
  components.complaints = round1(clamp(10 - signals.complaintCount * 2, 0, 10));

  // Risk flags (15 baseline minus flag penalties).
  const flagPenalty = signals.flags.reduce((sum, flag) => {
    if (flag.severity === 'HIGH') return sum + HIGH_FLAG_WEIGHT;
    if (flag.severity === 'MEDIUM') return sum + MEDIUM_FLAG_WEIGHT;
    return sum + LOW_FLAG_WEIGHT;
  }, 0);
  components.flags = round1(15 - flagPenalty);

  // Repeat suspensions are a multiplier on the positive score.
  const suspensionPenalty = signals.priorSuspensions * 8;
  components.suspensions = -suspensionPenalty;

  const raw =
    components.rating +
    components.acceptance +
    components.cancellation +
    components.cash +
    components.complaints +
    components.flags +
    components.suspensions;

  let score = clamp(Math.round(raw), 0, 100);

  const hasHighFlag = signals.flags.some((flag) => flag.severity === 'HIGH');

  // New-driver grace: do not destroy a beginner for a small sample, unless a
  // high-severity fraud flag says otherwise.
  if (signals.totalTrips < GRACE_TRIPS && !hasHighFlag) {
    score = Math.max(score, GRACE_MIN_SCORE);
    reasons.push(`New driver (${signals.totalTrips} trips): grace floor applied`);
  }

  // Collect human reasons from the signals.
  if (signals.ratingAvg < 3.5 && signals.totalTrips >= GRACE_TRIPS) {
    reasons.push(`Low rating ${signals.ratingAvg.toFixed(2)}`);
  }
  if (signals.cancellationRate > 0.3) {
    reasons.push(`High cancellation rate ${(signals.cancellationRate * 100).toFixed(0)}%`);
  }
  if (signals.unconfirmedPayments > 0) {
    reasons.push(`${signals.unconfirmedPayments} unconfirmed cash payment(s)`);
  }
  if (signals.complaintCount > 0) {
    reasons.push(`${signals.complaintCount} complaint(s)`);
  }
  if (signals.priorSuspensions > 0) {
    reasons.push(`${signals.priorSuspensions} prior suspension(s)`);
  }
  for (const flag of signals.flags) {
    reasons.push(`[${flag.code}] ${flag.detail}`);
  }

  // Stage: fraud flags can force a stage even when the score is decent.
  let stage: TrustStage;
  if (score < STAGE_THRESHOLDS.review || hasHighFlag) stage = 'SUSPENSION_REVIEW';
  else if (score < STAGE_THRESHOLDS.probation) stage = 'PROBATION';
  else if (score < STAGE_THRESHOLDS.warning) stage = 'WARNING';
  else if (score < STAGE_THRESHOLDS.watch) stage = 'WATCH';
  else stage = 'NORMAL';

  let recommendedAction: DriverTrustResult['recommendedAction'];
  switch (stage) {
    case 'SUSPENSION_REVIEW':
      recommendedAction =
        signals.priorSuspensions >= PERMANENT_AFTER_SUSPENSIONS
          ? 'PERMANENT_SUSPENSION'
          : 'TEMPORARY_SUSPENSION';
      break;
    case 'PROBATION':
      recommendedAction = 'PROBATION_ONLY';
      break;
    case 'WARNING':
      recommendedAction = 'WARN';
      break;
    case 'WATCH':
      recommendedAction = 'MONITOR';
      break;
    default:
      recommendedAction = 'NONE';
  }

  return { score, stage, flags: signals.flags, components, recommendedAction, reasons };
}

// ─── Fraud signal collection ────────────────────────────────

const FARE_FARMING_MAX_METERS = 100;
const FARE_FARMING_MIN_FARE = 200; // DA

/**
 * Builds the risk flags of one driver from the database.
 * Each query is bounded, so a scan stays cheap on a large fleet.
 */
export async function collectRiskFlags(
  prisma: PrismaClient,
  driverProfileId: string,
  signals: { unconfirmedPayments: number; cancellationRate: number; ratingAvg: number; complaintCount: number; lateConfirmations: number; priorSuspensions: number },
): Promise<RiskFlag[]> {
  const flags: RiskFlag[] = [];

  const driver = await prisma.driverProfile.findUnique({
    where: { id: driverProfileId },
    select: { userId: true, user: { select: { phone: true } } },
  });

  // Fare farming: tiny completed trips with a large fare.
  const shortHighFare = await prisma.trip.count({
    where: {
      driverId: driverProfileId,
      status: 'COMPLETED',
      distanceMeters: { lt: FARE_FARMING_MAX_METERS },
      fareFinal: { gte: FARE_FARMING_MIN_FARE },
    },
  });
  if (shortHighFare >= 3) {
    flags.push({
      code: 'FARE_FARMING',
      severity: 'HIGH',
      detail: `${shortHighFare} completed trips under ${FARE_FARMING_MAX_METERS} m with a fare of ${FARE_FARMING_MIN_FARE}+ DA`,
    });
  }

  // Same-phone collusion: the driver shares a phone number with a rider.
  if (driver?.user.phone) {
    const sharedPhoneTrips = await prisma.trip.count({
      where: {
        driverId: driverProfileId,
        rider: { phone: driver.user.phone },
      },
    });
    if (sharedPhoneTrips > 0) {
      flags.push({
        code: 'SAME_PHONE_COLLUSION',
        severity: 'HIGH',
        detail: `${sharedPhoneTrips} trip(s) where rider and driver share the same phone number`,
      });
    }
  }

  if (signals.unconfirmedPayments >= 5) {
    flags.push({
      code: 'UNCONFIRMED_CASH',
      severity: 'MEDIUM',
      detail: `${signals.unconfirmedPayments} unconfirmed cash payments`,
    });
  }
  if (signals.cancellationRate > 0.4) {
    flags.push({
      code: 'HIGH_CANCELLATION',
      severity: 'MEDIUM',
      detail: `Cancellation rate ${(signals.cancellationRate * 100).toFixed(0)}%`,
    });
  }
  if (signals.ratingAvg < 3.0) {
    flags.push({
      code: 'LOW_RATING',
      severity: 'MEDIUM',
      detail: `Average rating ${signals.ratingAvg.toFixed(2)}`,
    });
  }
  if (signals.complaintCount >= 10) {
    flags.push({
      code: 'REPEATED_COMPLAINTS',
      severity: 'MEDIUM',
      detail: `${signals.complaintCount} complaints`,
    });
  }
  if (signals.lateConfirmations >= 10) {
    flags.push({
      code: 'LATE_CONFIRMATIONS',
      severity: 'LOW',
      detail: `${signals.lateConfirmations} late cash confirmations`,
    });
  }
  if (signals.priorSuspensions >= PERMANENT_AFTER_SUSPENSIONS) {
    flags.push({
      code: 'REPEAT_SUSPENSIONS',
      severity: 'HIGH',
      detail: `${signals.priorSuspensions} prior suspensions`,
    });
  }

  return flags;
}

// ─── Evaluate one driver ────────────────────────────────────

export async function evaluateDriverTrust(
  prisma: PrismaClient,
  driverProfileId: string,
): Promise<DriverTrustScanRow | null> {
  const driver = await prisma.driverProfile.findUnique({
    where: { id: driverProfileId },
    include: {
      user: { select: { id: true, fullName: true } },
      suspensions: { where: { liftedAt: null }, orderBy: { startedAt: 'desc' }, take: 1 },
    },
  });
  if (!driver) return null;

  const priorSuspensions = await prisma.driverSuspension.count({ where: { driverId: driverProfileId } });

  // Live cash figure (the cached counter drifts; see driver-suspension.service).
  const unconfirmedPayments = await prisma.payment.count({
    where: { method: 'CASH', status: 'PENDING', trip: { driverId: driverProfileId } },
  });

  const recentTrips = driver.completedTrips30d + driver.cancelledTrips30d;
  const cancellationRate = recentTrips > 0 ? driver.cancelledTrips30d / recentTrips : 0;

  const flags = await collectRiskFlags(prisma, driverProfileId, {
    unconfirmedPayments,
    cancellationRate,
    ratingAvg: driver.ratingAvg,
    complaintCount: driver.complaintCount,
    lateConfirmations: driver.lateConfirmations,
    priorSuspensions,
  });

  const result = scoreDriverTrust({
    ratingAvg: driver.ratingAvg,
    totalTrips: driver.totalTrips,
    acceptanceRate: driver.acceptanceRate,
    cancellationRate,
    unconfirmedPayments,
    lateConfirmations: driver.lateConfirmations,
    complaintCount: driver.complaintCount,
    priorSuspensions,
    flags,
  });

  // An active suspension is the terminal stage, whatever the score says.
  if (driver.suspensions.length > 0) {
    return {
      ...result,
      stage: 'SUSPENDED',
      recommendedAction: 'NONE',
      driverProfileId: driver.id,
      userId: driver.user.id,
      fullName: driver.user.fullName,
      status: driver.status,
    };
  }

  return {
    ...result,
    driverProfileId: driver.id,
    userId: driver.user.id,
    fullName: driver.user.fullName,
    status: driver.status,
  };
}

// ─── Scan the fleet ────────────────────────────────────────

export interface ScanOptions {
  limit?: number;
  /** Narrow the scan to these driver profile ids (still bounded). */
  driverIds?: string[];
  /** Apply the recommended suspension (never warns/probates automatically). */
  apply?: boolean;
  /** Admin userId recorded in the audit trail, or 'SYSTEM'. */
  actorId?: string;
}

/**
 * Evaluates a bounded page of drivers, worst first.
 * When `apply` is true, SUSPENSION_REVIEW drivers are suspended (temporary,
 * or permanent after enough prior suspensions). Warnings/probation are only
 * recorded as audit entries so admins can act on them.
 */
export async function scanDriverTrust(
  prisma: PrismaClient,
  options: ScanOptions = {},
): Promise<DriverTrustScanRow[]> {
  const limit = Math.min(Math.max(options.limit ?? 100, 1), 500);
  const drivers = options.driverIds
    ? options.driverIds.slice(0, limit).map((id) => ({ id }))
    : await prisma.driverProfile.findMany({ select: { id: true }, take: limit });

  const rows: DriverTrustScanRow[] = [];
  for (const driver of drivers) {
    const row = await evaluateDriverTrust(prisma, driver.id);
    if (!row) continue;

    if (options.apply) {
      if (row.stage === 'SUSPENSION_REVIEW') {
        const type = row.recommendedAction === 'PERMANENT_SUSPENSION' ? 'PERMANENT' : 'TEMPORARY';
        const { suspensionId } = await applySuspension(
          prisma,
          row.driverProfileId,
          type,
          `Trust score ${row.score}/100 at ${row.stage}: ${row.reasons.slice(0, 5).join('; ')}`,
          options.actorId ?? 'SYSTEM',
        );
        row.applied = { suspensionId, type };
        row.stage = 'SUSPENDED';
      } else if (row.stage !== 'NORMAL' && row.stage !== 'SUSPENDED') {
        await prisma.auditLog.create({
          data: {
            adminId: options.actorId ?? 'SYSTEM',
            action: `DRIVER_TRUST_${row.stage}`,
            resource: 'DriverProfile',
            resourceId: row.driverProfileId,
            changes: {
              score: row.score,
              stage: row.stage,
              flags: row.flags.map((flag) => flag.code),
              reasons: row.reasons,
            },
          },
        });
      }
    }

    rows.push(row);
  }

  return rows.sort((a, b) => a.score - b.score);
}
