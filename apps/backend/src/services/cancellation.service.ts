/**
 * UberCole Cancellation Policy Engine
 * 
 * Spec §24.4 (CP-1 through CP-7):
 * - Free cancellation within grace period (configurable, default 3 min)
 * - Cancellation fee after grace period
 * - Driver compensation for late cancellation
 * - Rider penalty for repeated cancellations
 * - System cancellation (no driver found) — no fee
 * - Cancellation reason required
 * - All cancellations logged in audit trail
 */

import { PrismaClient } from '@prisma/client';
import {
  LedgerAccountKind,
  LedgerDirection,
  postWalletMovement,
} from './ledger.service.js';

// ─── Configuration ───────────────────────────────────────────
const GRACE_PERIOD_MINUTES = parseInt(process.env.CANCEL_GRACE_PERIOD_MIN || '3', 10);
const CANCELLATION_FEE = parseFloat(process.env.CANCEL_FEE || '2.00');
const DRIVER_COMPENSATION = parseFloat(process.env.CANCEL_DRIVER_COMP || '1.50');
const REPEAT_CANCEL_THRESHOLD = parseInt(process.env.CANCEL_REPEAT_THRESHOLD || '3', 10);
const REPEAT_CANCEL_WINDOW_HOURS = parseInt(process.env.CANCEL_WINDOW_HOURS || '24', 10);

export interface CancellationResult {
  feeApplied: boolean;
  feeAmount: number;
  driverCompensation: number;
  isRepeatOffender: boolean;
  recentCancellations: number;
}

/**
 * Evaluate cancellation policy for a trip.
 * Called BEFORE the trip status is set to CANCELLED.
 */
export async function evaluateCancellation(
  prisma: PrismaClient,
  tripId: string,
  cancelledBy: 'RIDER' | 'DRIVER' | 'SYSTEM',
  reason: string,
): Promise<CancellationResult> {
  const trip = await prisma.trip.findUnique({ where: { id: tripId } });
  if (!trip) throw new Error('Trip not found');

  // System cancellation — never charge
  if (cancelledBy === 'SYSTEM') {
    return { feeApplied: false, feeAmount: 0, driverCompensation: 0, isRepeatOffender: false, recentCancellations: 0 };
  }

  const now = new Date();
  const tripCreatedAt = new Date(trip.createdAt);
  const elapsedMinutes = (now.getTime() - tripCreatedAt.getTime()) / 60000;

  // Within grace period — free cancellation
  if (elapsedMinutes <= GRACE_PERIOD_MINUTES) {
    return { feeApplied: false, feeAmount: 0, driverCompensation: 0, isRepeatOffender: false, recentCancellations: 0 };
  }

  // After grace period — fee applies
  let feeAmount = CANCELLATION_FEE;
  const driverCompensation = DRIVER_COMPENSATION;

  // Check repeat offender (rider only)
  let isRepeatOffender = false;
  let recentCancellations = 0;
  if (cancelledBy === 'RIDER' && trip.riderId) {
    const windowStart = new Date(now.getTime() - REPEAT_CANCEL_WINDOW_HOURS * 60 * 60 * 1000);
    recentCancellations = await prisma.trip.count({
      where: { riderId: trip.riderId, status: { in: ['CANCELLED_BY_RIDER', 'CANCELLED_BY_DRIVER', 'CANCELLED_BY_SYSTEM'] }, updatedAt: { gte: windowStart } },
    });
    if (recentCancellations >= REPEAT_CANCEL_THRESHOLD) {
      isRepeatOffender = true;
      feeAmount *= 1.5; // 50% surcharge for repeat offenders
    }
  }

  return { feeApplied: true, feeAmount, driverCompensation, isRepeatOffender, recentCancellations };
}

/**
 * Apply cancellation fee to rider's wallet (if wallet payment) or record as debt.
 * Compensate driver's wallet.
 */
export async function applyCancellationFinancials(
  prisma: PrismaClient,
  tripId: string,
  result: CancellationResult,
  cancelledBy: 'RIDER' | 'DRIVER' | 'SYSTEM',
): Promise<void> {
  if (!result.feeApplied) return;

  const trip = await prisma.trip.findUnique({ where: { id: tripId }, include: { rider: true, driver: true } });
  if (!trip) return;

  await prisma.$transaction(async (tx) => {
    // Charge rider (deduct from wallet if available).
    // M-03: WalletTransaction.amount is a SIGNED delta of the wallet balance —
    // negative for every debit, positive for every credit — so statements and
    // any SUM(amount) report are correct.
    if (cancelledBy === 'RIDER' && trip.rider) {
      const wallet = await tx.wallet.findUnique({ where: { userId: trip.rider.id } });
      if (wallet && parseFloat(wallet.balance.toString()) >= result.feeAmount) {
        const updated = await tx.wallet.update({
          where: { id: wallet.id },
          data: { balance: { decrement: result.feeAmount } },
          select: { balance: true },
        });
        const walletTx = await tx.walletTransaction.create({
          data: {
            walletId: wallet.id,
            type: 'DEBIT',
            amount: -result.feeAmount,
            balanceAfter: parseFloat(updated.balance.toString()),
            description: `Cancellation fee for trip ${tripId}`,
          },
        });
        await postWalletMovement(tx, {
          walletTxId: walletTx.id,
          userId: trip.rider.id,
          amount: result.feeAmount,
          type: 'CANCELLATION_FEE',
          direction: LedgerDirection.DEBIT,
          ownerKind: LedgerAccountKind.USER_WALLET,
          counterKind: LedgerAccountKind.PLATFORM_REVENUE,
          refType: 'Trip',
          refId: tripId,
        });
      }
    }

    // Compensate the driver only when the RIDER cancelled late — a driver
    // cancelling their own trip must never be paid for it.
    if (cancelledBy === 'RIDER' && trip.driver && result.driverCompensation > 0) {
      const driverWallet = await tx.wallet.findUnique({ where: { userId: trip.driver.userId } });
      if (driverWallet) {
        const updated = await tx.wallet.update({
          where: { id: driverWallet.id },
          data: { balance: { increment: result.driverCompensation } },
          select: { balance: true },
        });
        const walletTx = await tx.walletTransaction.create({
          data: {
            walletId: driverWallet.id,
            type: 'CREDIT',
            amount: result.driverCompensation,
            balanceAfter: parseFloat(updated.balance.toString()),
            description: `Driver compensation for cancelled trip ${tripId}`,
          },
        });
        await postWalletMovement(tx, {
          walletTxId: walletTx.id,
          userId: trip.driver.userId,
          amount: result.driverCompensation,
          type: 'CANCELLATION_COMPENSATION',
          direction: LedgerDirection.CREDIT,
          ownerKind: LedgerAccountKind.DRIVER_PAYABLE,
          counterKind: LedgerAccountKind.PLATFORM_FLOAT,
          refType: 'Trip',
          refId: tripId,
        });
      }
    }
  });
}
