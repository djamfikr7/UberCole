/**
 * driver-suspension.service.ts — Automated driver suspension management.
 *
 * Suspension escalation model:
 *   1. Driver accumulates negative behavior signals (low ratings, unconfirmed
 *      payments, complaints, high cancellation rate)
 *   2. When thresholds are breached → TEMPORARY suspension (7 days)
 *   3. After 3 temporary suspensions → PERMANENT suspension
 *   4. Admins can manually suspend/lift/reinstate at any time
 *
 * Thresholds:
 *   - Rating below 3.0 (sustained over 10+ trips)
 *   - 5+ unconfirmed cash payments
 *   - 10+ complaints in 30 days
 *   - Cancellation rate > 40% (over 20+ trips)
 */

import type { PrismaClient } from '@prisma/client';
import type Redis from 'ioredis';
import type { Server as SocketIOServer } from 'socket.io';
import {
  LOW_RATING_THRESHOLD,
  UNCONFIRMED_PAYMENT_SUSPENSION_THRESHOLD,
  COMPLAINT_SUSPENSION_THRESHOLD,
  TEMPORARY_SUSPENSION_DAYS,
  ESCALATION_TO_PERMANENT_COUNT,
} from './payments.service.js';

// ─── Types ────────────────────────────────────────────────────

export interface SuspensionCheckResult {
  shouldSuspend: boolean;
  type: 'TEMPORARY' | 'PERMANENT';
  reason: string;
}

export interface DriverPerformanceMetrics {
  driverProfileId: string;
  ratingAvg: number;
  totalTrips: number;
  completedTrips30d: number;
  cancelledTrips30d: number;
  cancellationRate: number;
  unconfirmedPayments: number;
  lateConfirmations: number;
  complaintCount: number;
  acceptanceRate: number;
  activeSuspension: {
    id: string;
    type: 'TEMPORARY' | 'PERMANENT';
    reason: string;
    startedAt: Date;
    expiresAt: Date | null;
  } | null;
  pastSuspensionCount: number;
}

// ─── evaluateSuspension ──────────────────────────────────────

/**
 * Evaluates whether a driver should be suspended based on current metrics.
 * Called after trip completions, rating updates, and payment events.
 */
export async function evaluateSuspension(
  prisma: PrismaClient,
  driverProfileId: string,
): Promise<SuspensionCheckResult | null> {
  const driver = await prisma.driverProfile.findUnique({
    where: { id: driverProfileId },
    include: {
      suspensions: {
        where: { liftedAt: null },
        orderBy: { startedAt: 'desc' },
        take: 1,
      },
    },
  });

  if (!driver) return null;

  // Already suspended — skip
  if (driver.suspensions.length > 0) return null;
  if (driver.status === 'SUSPENDED_TEMPORARY' || driver.status === 'SUSPENDED_PERMANENT') return null;

  // Count past temporary suspensions for escalation
  const pastTempSuspensions = await prisma.driverSuspension.count({
    where: { driverId: driverProfileId, type: 'TEMPORARY' },
  });

  const reasons: string[] = [];

  // Check rating threshold (only if enough trips for statistical significance)
  if (driver.totalTrips >= 10 && driver.ratingAvg < LOW_RATING_THRESHOLD) {
    reasons.push(`Rating ${driver.ratingAvg.toFixed(2)} below threshold ${LOW_RATING_THRESHOLD}`);
  }

  // Unconfirmed cash payments — count from the ledger, not the cached counter.
  // The persisted `unconfirmedPayments` field drifts (incremented at trip
  // completion, decremented at confirm, never recomputed), which produced
  // false-positive suspensions of drivers who had confirmed recent payments
  // (live-device audit 2026-09-25). The authoritative value is the number of
  // CASH payments still PENDING for this driver's trips.
  const liveUnconfirmed = await prisma.payment.count({
    where: { method: 'CASH', status: 'PENDING', trip: { driverId: driverProfileId } },
  });
  if (liveUnconfirmed !== driver.unconfirmedPayments) {
    await prisma.driverProfile.update({
      where: { id: driverProfileId },
      data: { unconfirmedPayments: liveUnconfirmed },
    });
  }
  if (liveUnconfirmed >= UNCONFIRMED_PAYMENT_SUSPENSION_THRESHOLD) {
    reasons.push(`${liveUnconfirmed} unconfirmed cash payments (threshold: ${UNCONFIRMED_PAYMENT_SUSPENSION_THRESHOLD})`);
  }

  // Check complaints
  if (driver.complaintCount >= COMPLAINT_SUSPENSION_THRESHOLD) {
    reasons.push(`${driver.complaintCount} complaints in period (threshold: ${COMPLAINT_SUSPENSION_THRESHOLD})`);
  }

  // Check cancellation rate (only if enough trips)
  const totalRecentTrips = driver.completedTrips30d + driver.cancelledTrips30d;
  if (totalRecentTrips >= 20) {
    const cancellationRate = driver.cancelledTrips30d / totalRecentTrips;
    if (cancellationRate > 0.4) {
      reasons.push(`Cancellation rate ${(cancellationRate * 100).toFixed(0)}% exceeds 40% threshold`);
    }
  }

  if (reasons.length === 0) return null;

  // Determine suspension type: escalate to permanent after N temporary suspensions
  const type = pastTempSuspensions >= ESCALATION_TO_PERMANENT_COUNT ? 'PERMANENT' : 'TEMPORARY';
  const reason = reasons.join('; ');

  return { shouldSuspend: true, type, reason };
}

// ─── applySuspension ─────────────────────────────────────────

/**
 * Applies a suspension to a driver. Sets driver status and creates suspension record.
 *
 * Optional `redis`/`io` (audit 2026-12-25 S08): after commit, removes the driver
 * from the matching GEO index and emits `driver:status:rejected` to `user:{userId}`
 * so an in-flight accept cannot succeed and the driver app sees the rejection.
 * Existing callers that pass only the first 4 args keep working unchanged.
 */
export async function applySuspension(
  prisma: PrismaClient,
  driverProfileId: string,
  type: 'TEMPORARY' | 'PERMANENT',
  reason: string,
  triggeredBy: string, // userId or 'SYSTEM'
  redis?: Redis,
  io?: SocketIOServer,
): Promise<{ suspensionId: string }> {
  const driver = await prisma.driverProfile.findUnique({
    where: { id: driverProfileId },
    select: { ratingAvg: true, complaintCount: true, userId: true },
  });

  const expiresAt = type === 'TEMPORARY'
    ? new Date(Date.now() + TEMPORARY_SUSPENSION_DAYS * 24 * 60 * 60 * 1000)
    : null;

  const suspension = await prisma.$transaction(async (tx) => {
    const s = await tx.driverSuspension.create({
      data: {
        driverId: driverProfileId,
        type,
        reason,
        triggeredBy,
        expiresAt,
        ratingAtSuspension: driver?.ratingAvg ?? null,
        complaintsAtSuspension: driver?.complaintCount ?? null,
      },
    });

    await tx.driverProfile.update({
      where: { id: driverProfileId },
      data: {
        status: type === 'PERMANENT' ? 'SUSPENDED_PERMANENT' : 'SUSPENDED_TEMPORARY',
      },
    });

    return s;
  });

  // Post-commit availability cleanup: a suspended driver must disappear from
  // the matching GEO index immediately and be told why their status changed.
  if (redis && driver?.userId) {
    try {
      await redis.zrem('drivers:locations', driver.userId);
    } catch {
      // Redis failure must not fail the suspension commit.
    }
  }
  if (io && driver?.userId) {
    io.to(`user:${driver.userId}`).emit('driver:status:rejected', {
      status: type === 'PERMANENT' ? 'SUSPENDED_PERMANENT' : 'SUSPENDED_TEMPORARY',
      reason: 'DRIVER_SUSPENDED',
    });
  }

  return { suspensionId: suspension.id };
}

// ─── liftSuspension ──────────────────────────────────────────

/**
 * Lifts an active suspension (admin action or automatic expiry).
 */
export async function liftSuspension(
  prisma: PrismaClient,
  suspensionId: string,
  liftedBy: string,
): Promise<{ lifted: boolean; error?: string }> {
  const suspension = await prisma.driverSuspension.findUnique({
    where: { id: suspensionId },
  });

  if (!suspension) {
    return { lifted: false, error: 'Suspension not found' };
  }
  if (suspension.liftedAt) {
    return { lifted: false, error: 'Suspension already lifted' };
  }

  await prisma.$transaction(async (tx) => {
    await tx.driverSuspension.update({
      where: { id: suspensionId },
      data: { liftedAt: new Date(), liftedBy },
    });

    // Restore driver to OFFLINE (they can go online when ready)
    await tx.driverProfile.update({
      where: { id: suspension.driverId },
      data: { status: 'OFFLINE' },
    });
  });

  return { lifted: true };
}

// ─── checkAndApplyAutoSuspension ─────────────────────────────

/**
 * Convenience: evaluates + applies suspension if thresholds are breached.
 * Returns null if no suspension was applied.
 */
export async function checkAndApplyAutoSuspension(
  prisma: PrismaClient,
  driverProfileId: string,
): Promise<{ suspensionId: string; type: string; reason: string } | null> {
  const result = await evaluateSuspension(prisma, driverProfileId);
  if (!result || !result.shouldSuspend) return null;

  const { suspensionId } = await applySuspension(
    prisma,
    driverProfileId,
    result.type,
    result.reason,
    'SYSTEM',
  );

  return { suspensionId, type: result.type, reason: result.reason };
}

// ─── getDriverPerformance ────────────────────────────────────

/**
 * Retrieves comprehensive performance metrics for a driver.
 */
export async function getDriverPerformance(
  prisma: PrismaClient,
  driverProfileId: string,
): Promise<DriverPerformanceMetrics | null> {
  const driver = await prisma.driverProfile.findUnique({
    where: { id: driverProfileId },
    include: {
      suspensions: {
        where: { liftedAt: null },
        orderBy: { startedAt: 'desc' },
        take: 1,
      },
    },
  });

  if (!driver) return null;

  const pastSuspensionCount = await prisma.driverSuspension.count({
    where: { driverId: driverProfileId },
  });

  const totalRecentTrips = driver.completedTrips30d + driver.cancelledTrips30d;
  const cancellationRate = totalRecentTrips > 0
    ? driver.cancelledTrips30d / totalRecentTrips
    : 0;

  const activeSuspension = driver.suspensions.length > 0
    ? {
        id: driver.suspensions[0].id,
        type: driver.suspensions[0].type as 'TEMPORARY' | 'PERMANENT',
        reason: driver.suspensions[0].reason,
        startedAt: driver.suspensions[0].startedAt,
        expiresAt: driver.suspensions[0].expiresAt,
      }
    : null;

  return {
    driverProfileId: driver.id,
    ratingAvg: driver.ratingAvg,
    totalTrips: driver.totalTrips,
    completedTrips30d: driver.completedTrips30d,
    cancelledTrips30d: driver.cancelledTrips30d,
    cancellationRate: Math.round(cancellationRate * 100) / 100,
    unconfirmedPayments: driver.unconfirmedPayments,
    lateConfirmations: driver.lateConfirmations,
    complaintCount: driver.complaintCount,
    acceptanceRate: driver.acceptanceRate,
    activeSuspension,
    pastSuspensionCount,
  };
}

// ─── processExpiredSuspensions ───────────────────────────────

/**
 * Checks for expired temporary suspensions and lifts them automatically.
 * Should be called periodically (e.g., via cron or BullMQ repeatable job).
 */
export async function processExpiredSuspensions(
  prisma: PrismaClient,
): Promise<{ lifted: number }> {
  const now = new Date();

  const expired = await prisma.driverSuspension.findMany({
    where: {
      type: 'TEMPORARY',
      liftedAt: null,
      expiresAt: { lte: now },
    },
  });

  for (const suspension of expired) {
    await liftSuspension(prisma, suspension.id, 'SYSTEM');
  }

  return { lifted: expired.length };
}
