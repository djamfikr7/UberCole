/**
 * payments.service.ts — Cash-on-delivery payment processing for UberCole.
 *
 * Payment model:
 *   - CASH: rider pays driver directly upon trip completion.
 *     Payment is PENDING until driver confirms cash received.
 *   - WALLET: deduct from rider wallet balance immediately.
 *
 * Settlement (on confirmation):
 *   - Driver earning = 75% of fareFinal → credited to driver wallet
 *   - Platform fee = 25% of fareFinal → retained by platform
 *
 * Driver behavior tracking:
 *   - Unconfirmed payments accumulate → triggers suspension review
 *   - Late confirmations (>24h) tracked for performance scoring
 */

import type { Prisma, PrismaClient, PaymentMethod, PaymentStatus } from '@prisma/client';
import {
  LedgerAccountKind,
  LedgerDirection,
  LedgerOwnerType,
  postLedgerTx,
  postWalletMovement,
} from './ledger.service.js';

// ─── Types ────────────────────────────────────────────────────

const round2 = (n: number): number => Math.round(n * 100) / 100;

export interface ChargeResult {
  paymentId: string;
  status: PaymentStatus;
  driverEarning: number;
  platformFee: number;
}

export interface ChargeInput {
  tripId: string;
  amount: number;
  currency?: string;
  paymentMethod: PaymentMethod;
}

export type PaymentError =
  | 'PAYMENT_ALREADY_PROCESSED'
  | 'INVALID_PAYMENT_METHOD'
  | 'TRIP_NOT_FOUND'
  | 'TRIP_NOT_COMPLETED'
  | 'INSUFFICIENT_WALLET_BALANCE'
  | 'PAYMENT_NOT_FOUND'
  | 'PAYMENT_NOT_PENDING'
  | 'NOT_ASSIGNED_DRIVER'
  | 'ALREADY_CONFIRMED';

// ─── Configuration ───────────────────────────────────────────

/** Hours after trip completion before a payment is considered "late" to confirm */
export const LATE_CONFIRMATION_THRESHOLD_HOURS = 24;

/** Number of unconfirmed payments that triggers a temporary suspension review */
export const UNCONFIRMED_PAYMENT_SUSPENSION_THRESHOLD = 15;

/** Rating below which a driver is flagged for suspension review */
export const LOW_RATING_THRESHOLD = 3.0;

/** Number of complaints within 30 days that triggers suspension review */
export const COMPLAINT_SUSPENSION_THRESHOLD = 10;

/** Days a temporary suspension lasts before escalation review */
export const TEMPORARY_SUSPENSION_DAYS = 7;

/** Number of temporary suspensions before escalation to permanent */
export const ESCALATION_TO_PERMANENT_COUNT = 3;

// ─── Settlement ──────────────────────────────────────────────

/**
 * Driver gets 75% of fare, platform keeps 25%.
 */
export function calculateSettlement(fareFinal: number): {
  driverEarning: number;
  platformFee: number;
} {
  const driverEarning = Math.round(fareFinal * 0.75 * 100) / 100;
  const platformFee = Math.round(fareFinal * 0.25 * 100) / 100;
  return { driverEarning, platformFee };
}

// ─── Tipping ─────────────────────────────────────────────────
// Wallet-funded rider→driver tips. 100% goes to the driver (no platform fee).
// No migration: WalletTransaction.type is a free String (TIP_SENT/TIP_RECEIVED).

/** Minimum tip, DZD (whole dinars). */
export const TIP_MIN = 1;
/** Maximum tip per trip, DZD (abuse cap). */
export const TIP_MAX = 10_000;
/** Suggested chip amounts, DZD. */
export const TIP_CHIPS_DZD = [50, 100, 200] as const;

/** Returns an error code string when invalid, null when valid. */
export function validateTipAmount(amount: unknown): string | null {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return 'TIP_INVALID';
  if (!Number.isInteger(amount)) return 'TIP_INVALID';
  if (amount < TIP_MIN || amount > TIP_MAX) return 'TIP_OUT_OF_RANGE';
  return null;
}

export interface TipInput {
  tripId: string;
  riderId: string;
  amount: number;
}

export type TipError =
  | 'TRIP_NOT_FOUND'
  | 'TRIP_NOT_COMPLETED'
  | 'FORBIDDEN'
  | 'TIP_ALREADY_GIVEN'
  | 'TIP_INVALID'
  | 'TIP_OUT_OF_RANGE'
  | 'INSUFFICIENT_WALLET_BALANCE'
  | 'NO_DRIVER';

/**
 * Moves a wallet-funded tip rider → driver, atomically.
 * Guards: trip exists + COMPLETED + owned by rider + no prior TIP_SENT tx +
 * rider wallet funded. Driver wallet is found-or-created (same as earnings).
 */
export async function tipTrip(
  prisma: PrismaClient,
  input: TipInput,
): Promise<
  | { tip: { amount: number; riderBalanceAfter: number; driverBalanceAfter: number; driverUserId: string } }
  | { error: TipError; message: string }
> {
  const trip = await prisma.trip.findUnique({ where: { id: input.tripId } });
  if (!trip) return { error: 'TRIP_NOT_FOUND', message: 'Trip not found' };
  // Defense in depth: the route validates via zod, but direct service callers
  // get the same bounds check here. Codes map to 422 in trip.routes.ts.
  const tipAmountError = validateTipAmount(input.amount);
  if (tipAmountError) {
    return {
      error: tipAmountError as 'TIP_INVALID' | 'TIP_OUT_OF_RANGE',
      message: tipAmountError === 'TIP_OUT_OF_RANGE' ? 'Tip amount out of range' : 'Invalid tip amount',
    };
  }
  if (trip.status !== 'COMPLETED') return { error: 'TRIP_NOT_COMPLETED', message: 'Trip must be COMPLETED to tip' };
  if (trip.riderId !== input.riderId) return { error: 'FORBIDDEN', message: 'Only the trip rider can tip' };
  if (!trip.driverId) return { error: 'NO_DRIVER', message: 'Trip has no driver to tip' };
  const driverProfile = await prisma.driverProfile.findUnique({
    where: { id: trip.driverId },
    select: { id: true, userId: true },
  });
  if (!driverProfile) return { error: 'NO_DRIVER', message: 'Trip has no driver to tip' };

  try {
    return await prisma.$transaction(async (tx) => {
      const prior = await tx.walletTransaction.findFirst({
        where: { tripId: input.tripId, type: 'TIP_SENT' },
      });
      if (prior) return { error: 'TIP_ALREADY_GIVEN' as const, message: 'A tip was already given for this trip' };

      const debit = await tx.wallet.updateMany({
        where: { userId: input.riderId, balance: { gte: input.amount } },
        data: { balance: { decrement: input.amount } },
      });
      if (debit.count === 0) {
        return { error: 'INSUFFICIENT_WALLET_BALANCE' as const, message: 'Rider wallet has insufficient balance' };
      }
      const riderWallet = await tx.wallet.findUniqueOrThrow({ where: { userId: input.riderId } });
      const riderAfter = Number(riderWallet.balance);

      let driverWallet = await tx.wallet.findUnique({ where: { userId: driverProfile.userId } });
      if (!driverWallet) {
        driverWallet = await tx.wallet.create({ data: { userId: driverProfile.userId } });
      }
      await tx.wallet.update({ where: { id: driverWallet.id }, data: { balance: { increment: input.amount } } });
      const driverAfter = round2(Number(driverWallet.balance) + input.amount);

      const riderTx = await tx.walletTransaction.create({
        data: {
          walletId: riderWallet.id,
          type: 'TIP_SENT',
          amount: input.amount,
          balanceAfter: riderAfter,
          description: `Tip to driver for trip ${input.tripId}`,
          tripId: input.tripId,
        },
      });
      await postWalletMovement(tx, {
        walletTxId: riderTx.id,
        userId: input.riderId,
        amount: input.amount,
        type: 'TIP_SENT',
        direction: LedgerDirection.DEBIT,
        refType: 'Trip',
        refId: input.tripId,
      });
      const driverTx = await tx.walletTransaction.create({
        data: {
          walletId: driverWallet.id,
          type: 'TIP_RECEIVED',
          amount: input.amount,
          balanceAfter: driverAfter,
          description: `Tip from rider for trip ${input.tripId}`,
          tripId: input.tripId,
        },
      });
      await postWalletMovement(tx, {
        walletTxId: driverTx.id,
        userId: driverProfile.userId,
        amount: input.amount,
        type: 'TIP_RECEIVED',
        direction: LedgerDirection.CREDIT,
        refType: 'Trip',
        refId: input.tripId,
      });
      await tx.driverProfile.update({
        where: { id: driverProfile.id },
        data: { totalEarnings: { increment: input.amount } },
      });

      return { tip: { amount: input.amount, riderBalanceAfter: riderAfter, driverBalanceAfter: driverAfter, driverUserId: driverProfile.userId } };
    });
  } catch (err) {
    if ((err as { code?: string })?.code === 'P2002') {
      return { error: 'TIP_ALREADY_GIVEN', message: 'A tip was already given for this trip' };
    }
    throw err;
  }
}

// ─── chargeTrip ──────────────────────────────────────────────

/**
 * Creates a payment record for a completed trip.
 *
 * For CASH: records payment as PENDING (driver must confirm receipt).
 * For WALLET: deducts from rider wallet immediately → SUCCESS.
 *
 * Idempotent: if a Payment already exists for this trip with SUCCESS, returns error.
 */
export async function chargeTrip(
  prisma: PrismaClient | Prisma.TransactionClient,
  input: ChargeInput,
): Promise<ChargeResult | { error: PaymentError; message: string }> {
  // Verify trip exists + is completed
  const trip = await prisma.trip.findUnique({ where: { id: input.tripId } });
  if (!trip) {
    return { error: 'TRIP_NOT_FOUND', message: 'Trip not found' };
  }
  if (trip.status !== 'COMPLETED') {
    return { error: 'TRIP_NOT_COMPLETED', message: 'Trip must be COMPLETED to charge' };
  }

  // Idempotency: terminal or in-flight payment states must never be overwritten.
  const existing = await prisma.payment.findUnique({ where: { tripId: input.tripId } });
  if (existing && existing.status !== 'FAILED') {
    return { error: 'PAYMENT_ALREADY_PROCESSED', message: `Payment already ${existing.status}` };
  }
  if (existing && input.paymentMethod !== 'CASH' && input.paymentMethod !== 'WALLET') {
    return { error: 'INVALID_PAYMENT_METHOD', message: 'Invalid payment method. Only CASH and WALLET are supported.' };
  }
  if (existing && existing.method !== input.paymentMethod) {
    return { error: 'PAYMENT_ALREADY_PROCESSED', message: 'Payment method cannot be changed' };
  }

  // Settlement: 75/25 base split, plus driver tier reward bonus (P04) funded
  // from the platform fee — e.g. rewardPct 2% → driver 77%, platform 23%.
  const base = calculateSettlement(input.amount);
  let driverBonusPct = 0;
  if (trip.driverId) {
    const driverProfile = await prisma.driverProfile.findUnique({
      where: { id: trip.driverId },
      select: { userId: true },
    });
    if (driverProfile) {
      const { computeUserTier } = await import('../routes/loyalty.routes.js');
      const tierInfo = await computeUserTier(prisma as PrismaClient, driverProfile.userId, 'DRIVER');
      driverBonusPct = Number((tierInfo.benefits as { rewardPct: number }).rewardPct ?? 0);
    }
  }
  // rewardPct is a percentage (0-20) funded from the platform fee:
  // e.g. 2% → driver 77%, platform 23%.
  driverBonusPct = Math.min(20, Math.max(0, driverBonusPct));
  const bonusAmount = driverBonusPct > 0
    ? Math.min(base.platformFee, Math.round(input.amount * (driverBonusPct / 100) * 100) / 100)
    : 0;
  const driverEarning = Math.round((base.driverEarning + bonusAmount) * 100) / 100;
  const platformFee = Math.round((base.platformFee - bonusAmount) * 100) / 100;
  const currency = input.currency ?? 'DZD';

  let status: PaymentStatus = 'PENDING';
  if (input.paymentMethod !== 'CASH' && input.paymentMethod !== 'WALLET') {
    return { error: 'INVALID_PAYMENT_METHOD', message: 'Invalid payment method. Only CASH and WALLET are supported.' };
  }

  // All writes below run in ONE transaction: a failure after the rider's wallet
  // debit must never leave a completed trip with a missing or SUCCESS payment.
  let payment: { id: string };
  const perform = async (tx: Prisma.TransactionClient) => {
    if (input.paymentMethod === 'WALLET') {
      const debit = await tx.wallet.updateMany({
        where: { userId: trip.riderId, balance: { gte: input.amount } },
        data: { balance: { decrement: input.amount } },
      });
      if (debit.count === 0) {
        throw Object.assign(new Error('Rider wallet has insufficient balance'), {
          code: 'INSUFFICIENT_WALLET_BALANCE',
        });
      }
      const wallet = await tx.wallet.findUniqueOrThrow({ where: { userId: trip.riderId } });
      const walletTx = await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          type: 'TRIP_PAYMENT',
          amount: input.amount,
          balanceAfter: wallet.balance,
          description: `Trip payment for ${input.tripId}`,
          tripId: input.tripId,
        },
      });
      await postWalletMovement(tx, {
        walletTxId: walletTx.id,
        userId: trip.riderId,
        amount: input.amount,
        type: 'TRIP_PAYMENT',
        direction: LedgerDirection.DEBIT,
        refType: 'Trip',
        refId: input.tripId,
      });
      status = 'SUCCESS';
    }

    // Only create when no Payment exists, or update a FAILED payment of the
    // SAME method to the target status. Never upsert across methods or onto
    // PENDING CASH / SUCCESS / REFUNDED (audit 2026-12-25 S06).
    let paymentRow: { id: string };
    if (existing) {
      const claimed = await tx.payment.updateMany({
        where: { tripId: input.tripId, status: 'FAILED', method: input.paymentMethod },
        data: {
          status,
          amount: input.amount,
          currency,
          driverEarning,
          platformFee,
          ...(status === 'SUCCESS' ? { confirmedAt: new Date(), settledAt: new Date() } : {}),
        },
      });
      if (claimed.count !== 1) {
        throw Object.assign(new Error('Payment already processed'), { code: 'PAYMENT_ALREADY_PROCESSED' });
      }
      paymentRow = { id: existing.id };
    } else {
      try {
        paymentRow = await tx.payment.create({
          data: {
            tripId: input.tripId,
            method: input.paymentMethod,
            status,
            amount: input.amount,
            currency,
            driverEarning,
            platformFee,
            ...(status === 'SUCCESS' ? { confirmedAt: new Date(), settledAt: new Date() } : {}),
          },
        });
      } catch (err) {
        // Concurrent charge created the row first — do not overwrite it.
        if ((err as { code?: string })?.code === 'P2002') {
          throw Object.assign(new Error('Payment already processed'), { code: 'PAYMENT_ALREADY_PROCESSED' });
        }
        throw err;
      }
    }

    await tx.trip.update({
      where: { id: input.tripId },
      data: {
        paymentStatus: status,
        paymentId: paymentRow.id,
        fareFinal: input.amount,
      },
    });

    if (status === 'SUCCESS' && trip.driverId) {
      await creditDriverWalletTx(tx, trip.driverId, driverEarning, input.tripId);
    }
    return paymentRow;
  };
  try {
    const client = prisma as PrismaClient;
    payment = typeof client.$transaction === 'function'
      ? await client.$transaction(perform)
      : await perform(prisma as Prisma.TransactionClient);
  } catch (err) {
    if ((err as { code?: string })?.code === 'INSUFFICIENT_WALLET_BALANCE') {
      return { error: 'INSUFFICIENT_WALLET_BALANCE', message: (err as Error).message };
    }
    if ((err as { code?: string })?.code === 'PAYMENT_ALREADY_PROCESSED') {
      return { error: 'PAYMENT_ALREADY_PROCESSED', message: (err as Error).message };
    }
    throw err;
  }

  return {
    paymentId: payment.id,
    status,
    driverEarning,
    platformFee,
  };
}

// ─── confirmCashPayment ──────────────────────────────────────

/**
 * Driver confirms they received cash from the rider.
 * Transitions payment PENDING → SUCCESS and credits driver wallet.
 * Tracks late confirmations for performance scoring.
 */
export async function confirmCashPayment(
  prisma: PrismaClient,
  tripId: string,
  driverProfileId: string,
): Promise<
  | { success: true; paymentId: string; driverEarning: number; wasLate: boolean }
  | { error: PaymentError; message: string }
> {
  const payment = await prisma.payment.findUnique({
    where: { tripId },
    include: { trip: true },
  });

  if (!payment) {
    return { error: 'PAYMENT_NOT_FOUND', message: 'Payment not found for this trip' };
  }
  if (payment.status !== 'PENDING') {
    return { error: 'ALREADY_CONFIRMED', message: `Payment already ${payment.status}` };
  }
  if (payment.method !== 'CASH') {
    return { error: 'INVALID_PAYMENT_METHOD', message: 'Only cash payments require confirmation' };
  }

  // Verify this driver is assigned to the trip
  if (payment.trip.driverId !== driverProfileId) {
    return { error: 'NOT_ASSIGNED_DRIVER', message: 'You are not the assigned driver for this trip' };
  }

  const now = new Date();
  const driverEarning = Number(payment.driverEarning ?? 0);

  // Check if confirmation is late (>24h after trip completion)
  const completedAt = payment.trip.completedAt ?? payment.createdAt;
  const hoursSinceCompletion = (now.getTime() - completedAt.getTime()) / (1000 * 60 * 60);
  const wasLate = hoursSinceCompletion > LATE_CONFIRMATION_THRESHOLD_HOURS;

  // Atomic: confirm payment + credit driver wallet + update metrics
  try {
    await prisma.$transaction(async (tx) => {
      // Claim PENDING before any settlement writes. Two driver sessions can
      // confirm the same cash payment concurrently; only one may win this CAS
      // and reach wallet/ledger crediting.
      const claimed = await tx.payment.updateMany({
        where: { tripId, status: 'PENDING', method: 'CASH', confirmedBy: null },
        data: {
          status: 'SUCCESS',
          confirmedAt: now,
          confirmedBy: driverProfileId,
          settledAt: now,
        },
      });
      if (claimed.count !== 1) {
        throw Object.assign(new Error('Payment was already confirmed'), { code: 'PAYMENT_CONFIRM_RACE' });
      }

    // Update trip payment status
    await tx.trip.update({
      where: { id: tripId },
      data: { paymentStatus: 'SUCCESS' },
    });

    // Credit driver wallet
    await creditDriverWalletTx(tx, driverProfileId, driverEarning, tripId);

    // Cash facet: the driver holds the fare in cash; the platform's share is
    // revenue and the driver's share is a payable (already credited above).
    const fare = round2(Number(payment.amount));
    const revenue = round2(Math.max(0, fare - driverEarning));
    const floatCredit = round2(fare - revenue);
    await postLedgerTx(tx, {
      type: 'CASH_SETTLEMENT',
      idempotencyKey: `payment:${payment.id}:cash`,
      refType: 'Payment',
      refId: payment.id,
      postings: [
        { ownerType: LedgerOwnerType.PLATFORM, ownerId: 'platform', kind: LedgerAccountKind.CASH_CLEARING, direction: LedgerDirection.DEBIT, amount: fare },
        ...(floatCredit > 0
          ? [{ ownerType: LedgerOwnerType.PLATFORM, ownerId: 'platform' as const, kind: LedgerAccountKind.PLATFORM_FLOAT, direction: LedgerDirection.CREDIT, amount: floatCredit }]
          : []),
        ...(revenue > 0
          ? [{ ownerType: LedgerOwnerType.PLATFORM, ownerId: 'platform' as const, kind: LedgerAccountKind.PLATFORM_REVENUE, direction: LedgerDirection.CREDIT, amount: revenue }]
          : []),
      ],
    });

    // Update driver metrics: decrement unconfirmed, track late
    const metricUpdate: Record<string, unknown> = {
      unconfirmedPayments: { decrement: 1 },
    };
    if (wasLate) {
      metricUpdate.lateConfirmations = { increment: 1 };
    }
    await tx.driverProfile.update({
      where: { id: driverProfileId },
      data: metricUpdate,
    });
    });
  } catch (err) {
    if ((err as { code?: string })?.code === 'PAYMENT_CONFIRM_RACE') {
      return { error: 'ALREADY_CONFIRMED', message: 'Payment was already confirmed' };
    }
    throw err;
  }

  return { success: true, paymentId: payment.id, driverEarning, wasLate };
}

// ─── creditDriverWallet ──────────────────────────────────────

/**
 * Credits a driver's wallet with their earning from a trip.
 */
async function creditDriverWallet(
  client: PrismaClient | Prisma.TransactionClient,
  driverProfileId: string,
  amount: number,
  tripId: string,
): Promise<void> {
  const driver = await client.driverProfile.findUnique({
    where: { id: driverProfileId },
    select: { userId: true },
  });
  if (!driver) return;

  let wallet = await client.wallet.findUnique({ where: { userId: driver.userId } });
  if (!wallet) {
    wallet = await client.wallet.create({ data: { userId: driver.userId } });
  }

  const newBalance = round2(Number(wallet.balance) + amount);
  await client.wallet.update({ where: { id: wallet.id }, data: { balance: newBalance } });
  const walletTx = await client.walletTransaction.create({
    data: {
      walletId: wallet.id,
      type: 'TRIP_EARNING',
      amount,
      balanceAfter: newBalance,
      description: `Earning from trip ${tripId} (75% share)`,
      tripId,
    },
  });
  await postWalletMovement(client, {
    walletTxId: walletTx.id,
    userId: driver.userId,
    amount,
    type: 'TRIP_EARNING',
    direction: LedgerDirection.CREDIT,
    refType: 'Trip',
    refId: tripId,
  });
  // Update driver total earnings stat
  await client.driverProfile.update({
    where: { id: driverProfileId },
    data: { totalEarnings: { increment: amount } },
  });
}

/**
 * Transaction-scoped version of creditDriverWallet.
 */
async function creditDriverWalletTx(
  tx: any,
  driverProfileId: string,
  amount: number,
  tripId: string,
): Promise<void> {
  const driver = await tx.driverProfile.findUnique({
    where: { id: driverProfileId },
    select: { userId: true },
  });
  if (!driver) return;

  let wallet = await tx.wallet.findUnique({ where: { userId: driver.userId } });
  if (!wallet) {
    wallet = await tx.wallet.create({ data: { userId: driver.userId } });
  }

  // Atomic balance increment (guarded by the wallet's current balance so a
  // concurrent movement cannot be lost via read-then-write).
  const credited = await tx.wallet.updateMany({
    where: { id: wallet.id },
    data: { balance: { increment: amount } },
  });
  if (credited.count !== 1) {
    throw Object.assign(new Error('Driver wallet vanished'), { code: 'WALLET_NOT_FOUND' });
  }
  const updatedWallet = await tx.wallet.findUniqueOrThrow({ where: { id: wallet.id } });
  const newBalance = round2(Number(updatedWallet.balance));
  const walletTx = await tx.walletTransaction.create({
    data: {
      walletId: wallet.id,
      type: 'TRIP_EARNING',
      amount,
      balanceAfter: newBalance,
      description: `Earning from trip ${tripId} (75% share)`,
      tripId,
    },
  });
  await postWalletMovement(tx, {
    walletTxId: walletTx.id,
    userId: driver.userId,
    amount,
    type: 'TRIP_EARNING',
    direction: LedgerDirection.CREDIT,
    refType: 'Trip',
    refId: tripId,
  });
  await tx.driverProfile.update({
    where: { id: driverProfileId },
    data: { totalEarnings: { increment: amount } },
  });
}

// ─── refundTrip ──────────────────────────────────────────────

/**
 * Refunds a payment (e.g., for disputed trips).
 * For CASH: marks as refunded (physical cash return handled offline).
 * For WALLET: credits rider wallet back.
 */
export async function refundTrip(
  prisma: PrismaClient,
  tripId: string,
  amount?: number,
): Promise<{ refunded: boolean; error?: string }> {
  const payment = await prisma.payment.findUnique({
    where: { tripId },
    include: { trip: true },
  });
  if (!payment) {
    return { refunded: false, error: 'Payment not found' };
  }
  if (payment.status !== 'SUCCESS') {
    return { refunded: false, error: 'Payment not in SUCCESS state' };
  }

  const refundAmount = round2(amount ?? Number(payment.amount));
  if (!Number.isFinite(refundAmount) || refundAmount <= 0 || refundAmount > Number(payment.amount) + 0.01) {
    return { refunded: false, error: 'Invalid refund amount' };
  }
  const isFullRefund = refundAmount >= Number(payment.amount) - 0.01;
  const refundRatio = refundAmount / Number(payment.amount);

  try {
    await prisma.$transaction(async (tx) => {
      // Conditional status flip prevents concurrent/double refunds from double-crediting.
    const claimed = await tx.payment.updateMany({
      where: { tripId, status: 'SUCCESS' },
      data: { status: 'REFUNDED' },
    });
    if (claimed.count === 0) {
      throw Object.assign(new Error('Payment not in SUCCESS state'), { code: 'REFUND_CONFLICT' });
    }

    await tx.trip.update({
      where: { id: tripId },
      data: { paymentStatus: 'REFUNDED' },
    });

    // If wallet payment, credit rider back (only WALLET payments debited the rider).
    if (payment.method === 'WALLET') {
      const riderWallet = await tx.wallet.findUnique({ where: { userId: payment.trip.riderId } });
      if (riderWallet) {
        const newBalance = round2(Number(riderWallet.balance) + refundAmount);
        await tx.wallet.update({ where: { id: riderWallet.id }, data: { balance: newBalance } });
        const walletTx = await tx.walletTransaction.create({
          data: {
            walletId: riderWallet.id,
            type: 'REFUND',
            amount: refundAmount,
            balanceAfter: newBalance,
            description: `Refund for trip ${tripId}`,
            tripId,
          },
        });
        await postWalletMovement(tx, {
          walletTxId: walletTx.id,
          userId: payment.trip.riderId,
          amount: refundAmount,
          type: 'REFUND',
          direction: LedgerDirection.CREDIT,
          refType: 'Trip',
          refId: tripId,
        });
      }
    }

    // Reverse the driver's earning proportionally (only the amount actually credited).
    if (payment.settledAt && Number(payment.driverEarning) > 0 && payment.trip.driverId) {
      const driver = await tx.driverProfile.findUnique({
        where: { id: payment.trip.driverId },
        select: { userId: true },
      });
      if (driver) {
        const driverWallet = await tx.wallet.findUnique({ where: { userId: driver.userId } });
        if (driverWallet) {
          const requested = isFullRefund
            ? Number(payment.driverEarning)
            : round2(Number(payment.driverEarning) * refundRatio);
          // Never drive the wallet negative; ledger movement must match the real debit.
          const deduction = Math.min(requested, round2(Number(driverWallet.balance)));
          if (deduction > 0) {
            const newBalance = round2(Number(driverWallet.balance) - deduction);
            await tx.wallet.update({ where: { id: driverWallet.id }, data: { balance: newBalance } });
            const walletTx = await tx.walletTransaction.create({
              data: {
                walletId: driverWallet.id,
                type: 'REFUND',
                amount: -deduction,
                balanceAfter: newBalance,
                description: `Earning reversal for refunded trip ${tripId}`,
                tripId,
              },
            });
            await postWalletMovement(tx, {
              walletTxId: walletTx.id,
              userId: driver.userId,
              amount: deduction,
              type: 'REFUND',
              direction: LedgerDirection.DEBIT,
              refType: 'Trip',
              refId: tripId,
            });
            await tx.driverProfile.update({
              where: { id: payment.trip.driverId },
              data: { totalEarnings: { decrement: deduction } },
            });
          }
        }
      }
    }
  });
  } catch (err) {
    if ((err as { code?: string })?.code === 'REFUND_CONFLICT') {
      return { refunded: false, error: 'Payment not in SUCCESS state' };
    }
    throw err;
  }

  return { refunded: true };
}

// ─── getTripPaymentSummary ───────────────────────────────────

export interface TripPaymentSummary {
  tripId: string;
  fareFinal: number | null;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  driverEarning: number | null;
  platformFee: number | null;
  confirmedAt: Date | null;
  settledAt: Date | null;
}

export async function getTripPaymentSummary(
  prisma: PrismaClient,
  tripId: string,
): Promise<TripPaymentSummary | null> {
  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    include: { payment: true },
  });
  if (!trip) return null;

  const payment = trip.payment;

  return {
    tripId: trip.id,
    fareFinal: trip.fareFinal ? Number(trip.fareFinal) : null,
    paymentMethod: trip.paymentMethod,
    paymentStatus: trip.paymentStatus,
    driverEarning: payment?.driverEarning ? Number(payment.driverEarning) : null,
    platformFee: payment?.platformFee ? Number(payment.platformFee) : null,
    confirmedAt: payment?.confirmedAt ?? null,
    settledAt: payment?.settledAt ?? null,
  };
}

// ─── getDriverPendingPayments ────────────────────────────────

/**
 * Gets all pending (unconfirmed) cash payments for a driver.
 */
export async function getDriverPendingPayments(
  prisma: PrismaClient,
  driverProfileId: string,
) {
  return prisma.payment.findMany({
    where: {
      status: 'PENDING',
      method: 'CASH',
      trip: { driverId: driverProfileId },
    },
    include: {
      trip: {
        select: {
          id: true,
          fareFinal: true,
          fareEstimate: true,
          completedAt: true,
          pickupAddress: true,
          destinationAddress: true,
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  });
}
