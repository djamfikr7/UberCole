/**
 * payments.service.ts — Payment processing for UberCole.
 *
 * MVP scope (per wiki/Roadmap.md exit criteria: "pay with a card"):
 *   - CARD: Stripe PaymentIntent (create, confirm, capture)
 *   - CASH: driver-collected, no external charge — just record
 *   - WALLET: deduct from wallet balance (V1 — stub for now)
 *
 * Integration: called from trip.routes.ts on COMPLETED status to charge the rider.
 * Also exposes a webhook handler for Stripe async events (payment_failed, etc.)
 *
 * Business rules:
 *   - Driver earning = 75% of fareFinal
 *   - Platform fee = 25% of fareFinal
 *   - Cancellation fee: if driver already arrived, charge cancellationFee
 */

import type { PrismaClient, Payment, PaymentMethod, PaymentStatus, Trip } from '@prisma/client';
import Stripe from 'stripe';

// ─── Types ────────────────────────────────────────────────────

export interface ChargeResult {
  paymentId: string;
  status: PaymentStatus;
  providerPaymentId?: string;
  driverEarning: number;
  platformFee: number;
}

export interface ChargeInput {
  tripId: string;
  amount: number;
  currency?: string;
  paymentMethod: PaymentMethod;
  stripeCustomerId?: string;
  stripePaymentMethodId?: string;
}

export type PaymentError =
  | 'PAYMENT_ALREADY_PROCESSED'
  | 'STRIPE_CHARGE_FAILED'
  | 'INVALID_PAYMENT_METHOD'
  | 'TRIP_NOT_FOUND'
  | 'TRIP_NOT_COMPLETED';

// ─── Stripe client (lazy init) ──────────────────────────────

let stripeClient: Stripe | null = null;

function getStripe(): Stripe {
  if (!stripeClient) {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) {
      throw new Error('STRIPE_SECRET_KEY not configured');
    }
    stripeClient = new Stripe(key, { apiVersion: '2024-06-20' as Stripe.LatestApiVersion });
  }
  return stripeClient;
}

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

// ─── chargeTrip ──────────────────────────────────────────────

/**
 * Charges a completed trip.
 *
 * For CARD: creates + captures a Stripe PaymentIntent.
 * For CASH: just records the payment (driver collects cash).
 * For WALLET: deducts from rider wallet (V1 stub → returns PENDING).
 *
 * Idempotent: if a Payment already exists for this trip, returns error.
 */
export async function chargeTrip(
  prisma: PrismaClient,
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

  // Idempotency: check existing payment
  const existing = await prisma.payment.findUnique({ where: { tripId: input.tripId } });
  if (existing && existing.status === 'SUCCESS') {
    return { error: 'PAYMENT_ALREADY_PROCESSED', message: 'Payment already processed' };
  }

  const { driverEarning, platformFee } = calculateSettlement(input.amount);
  const currency = input.currency ?? 'USD';

  // Process by method
  let providerPaymentId: string | null = null;
  let status: PaymentStatus = 'PENDING';

  if (input.paymentMethod === 'CARD') {
    try {
      const stripe = getStripe();
      const intent = await stripe.paymentIntents.create({
        amount: Math.round(input.amount * 100), // Stripe uses cents
        currency: currency.toLowerCase(),
        metadata: { tripId: input.tripId },
        ...(input.stripePaymentMethodId
          ? { payment_method: input.stripePaymentMethodId, confirm: true }
          : {}),
      });
      providerPaymentId = intent.id;
      status = intent.status === 'succeeded' ? 'SUCCESS' : 'PROCESSING';
    } catch {
      // Stripe charge failed — record the attempt as FAILED
      const payment = await prisma.payment.upsert({
        where: { tripId: input.tripId },
        update: { status: 'FAILED', failedReason: 'Stripe charge failed' },
        create: {
          tripId: input.tripId,
          method: input.paymentMethod,
          status: 'FAILED',
          amount: input.amount,
          currency,
          provider: 'stripe',
          driverEarning,
          platformFee,
          failedReason: 'Stripe charge failed',
        },
      });
      void payment;
      return { error: 'STRIPE_CHARGE_FAILED', message: 'Stripe charge failed' };
    }
  } else if (input.paymentMethod === 'CASH') {
    // Cash — driver collects. Mark as PENDING (driver confirms on app).
    status = 'PENDING';
  } else if (input.paymentMethod === 'WALLET') {
    // V1 stub: wallet deduction not yet implemented
    status = 'PENDING';
  } else {
    return { error: 'INVALID_PAYMENT_METHOD', message: 'Invalid payment method' };
  }

  // Record the payment
  const payment = await prisma.payment.upsert({
    where: { tripId: input.tripId },
    update: {
      status,
      provider: input.paymentMethod === 'CARD' ? 'stripe' : null,
      providerPaymentId,
      driverEarning,
      platformFee,
    },
    create: {
      tripId: input.tripId,
      method: input.paymentMethod,
      status,
      amount: input.amount,
      currency,
      provider: input.paymentMethod === 'CARD' ? 'stripe' : null,
      providerPaymentId,
      driverEarning,
      platformFee,
    },
  });

  // Update trip payment status
  await prisma.trip.update({
    where: { id: input.tripId },
    data: {
      paymentStatus: status,
      paymentId: payment.id,
      fareFinal: input.amount,
    },
  });

  return {
    paymentId: payment.id,
    status,
    providerPaymentId: providerPaymentId ?? undefined,
    driverEarning,
    platformFee,
  };
}

// ─── handleStripeWebhook ─────────────────────────────────────

/**
 * Processes a Stripe webhook event.
 * Updates the Payment record based on the event type.
 */
export async function handleStripeWebhook(
  prisma: PrismaClient,
  event: Stripe.Event,
): Promise<void> {
  switch (event.type) {
    case 'payment_intent.succeeded': {
      const intent = event.data.object as Stripe.PaymentIntent;
      const tripId = intent.metadata?.tripId;
      if (!tripId) return;

      const payment = await prisma.payment.findUnique({ where: { tripId } });
      if (!payment) return;

      await prisma.payment.update({
        where: { tripId },
        data: {
          status: 'SUCCESS',
          providerPaymentId: intent.id,
          providerResponse: intent as unknown as import('@prisma/client').Prisma.InputJsonValue,
        },
      });

      await prisma.trip.update({
        where: { id: tripId },
        data: { paymentStatus: 'SUCCESS' },
      });
      break;
    }
    case 'payment_intent.payment_failed': {
      const intent = event.data.object as Stripe.PaymentIntent;
      const tripId = intent.metadata?.tripId;
      if (!tripId) return;

      await prisma.payment.updateMany({
        where: { tripId },
        data: {
          status: 'FAILED',
          failedReason: intent.last_payment_error?.message ?? 'Payment failed',
        },
      });

      await prisma.trip.updateMany({
        where: { id: tripId },
        data: { paymentStatus: 'FAILED' },
      });
      break;
    }
    default:
      // Unhandled event type — ignore for MVP
      break;
  }
}

// ─── refundTrip ──────────────────────────────────────────────

/**
 * Refunds a payment (e.g., for cancelled trips where driver already arrived).
 * Creates a Stripe refund if the original was a card charge.
 */
export async function refundTrip(
  prisma: PrismaClient,
  tripId: string,
  amount?: number,
): Promise<{ refunded: boolean; error?: string }> {
  const payment = await prisma.payment.findUnique({ where: { tripId } });
  if (!payment) {
    return { refunded: false, error: 'Payment not found' };
  }
  if (payment.status !== 'SUCCESS') {
    return { refunded: false, error: 'Payment not in SUCCEEDED state' };
  }

  if (payment.provider === 'stripe' && payment.providerPaymentId) {
    try {
      const stripe = getStripe();
      await stripe.refunds.create({
        payment_intent: payment.providerPaymentId,
        ...(amount ? { amount: Math.round(amount * 100) } : {}),
      });
    } catch (err) {
      return {
        refunded: false,
        error: err instanceof Error ? err.message : 'Stripe refund failed',
      };
    }
  }

  await prisma.payment.update({
    where: { tripId },
    data: { status: 'REFUNDED' },
  });

  await prisma.trip.update({
    where: { id: tripId },
    data: { paymentStatus: 'REFUNDED' },
  });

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
  stripeReceipt?: string;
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
    stripeReceipt: payment?.providerPaymentId ?? undefined,
  };
}
