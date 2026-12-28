/**
 * payment.routes.ts — Cash-on-delivery payment endpoints
 *
 * Endpoints:
 *  POST /payments/charge              — create payment record for completed trip
 *  POST /payments/:tripId/confirm     — driver confirms cash received
 *  GET  /payments/:tripId             — get payment summary for a trip
 *  GET  /payments/pending             — driver's pending (unconfirmed) payments
 *  POST /payments/:tripId/refund      — refund a trip payment (admin)
 */

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import {
  chargeTrip,
  confirmCashPayment,
  getTripPaymentSummary,
  getDriverPendingPayments,
  refundTrip,
  retryPendingWalletPayment,
  switchPendingPaymentMethod,
} from '../services/payments.service.js';
import { notifyUser } from '../services/notification.service.js';

const chargeSchema = z.object({
  tripId: z.string().min(1),
  amount: z.number().positive(),
  currency: z.string().min(3).max(3).optional().default('DZD'),
});

export const paymentRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma, authenticate, authorize } = fastify as unknown as {
    prisma: import('@prisma/client').PrismaClient;
    authenticate: (req: unknown) => void;
    authorize: (roles: string[]) => (req: unknown) => void;
  };

  // POST /payments/charge — create payment for a completed trip
  fastify.post('/charge', { preHandler: [authenticate] }, async (request, reply) => {
    const parseResult = chargeSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        error: 'VALIDATION_ERROR',
        details: parseResult.error.flatten(),
      });
    }

    const { tripId, amount, currency } = parseResult.data;

    // Verify the trip belongs to the rider
    const trip = await prisma.trip.findUnique({ where: { id: tripId } });
    if (!trip) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });
    }

    const userId = (request as { user: { userId: string; role: string } }).user.userId;
    const role = (request as { user: { userId: string; role: string } }).user.role;
    if (role !== 'RIDER' || trip.riderId !== userId) {
      return reply.status(403).send({ error: 'FORBIDDEN' });
    }
    // The charge amount is always bound to the trip's settled fare.
    if (Math.abs(amount - Number(trip.fareFinal ?? trip.fareEstimate)) > 0.01) {
      return reply.status(422).send({ error: 'INVALID_AMOUNT', message: 'Amount does not match the trip fare' });
    }

    const result = await chargeTrip(prisma, {
      tripId,
      amount,
      currency,
      paymentMethod: trip.paymentMethod,
    });

    if ('error' in result) {
      return reply.status(422).send({ error: result.error, message: result.message });
    }

    return reply.send(result);
  });

  // POST /payments/:tripId/confirm — driver confirms cash received
  fastify.post('/:tripId/confirm', { preHandler: [authenticate] }, async (request, reply) => {
    const { tripId } = request.params as { tripId: string };
    const { userId, role } = (request as { user: { userId: string; role: string } }).user;

    if (role !== 'DRIVER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only drivers can confirm payments' });
    }

    const driverProfile = await prisma.driverProfile.findUnique({ where: { userId } });
    if (!driverProfile) {
      return reply.status(404).send({ error: 'DRIVER_PROFILE_NOT_FOUND' });
    }

    const result = await confirmCashPayment(prisma, tripId, driverProfile.id);

    if ('error' in result) {
      const statusMap: Record<string, number> = {
        PAYMENT_NOT_FOUND: 404,
        ALREADY_CONFIRMED: 409,
        NOT_ASSIGNED_DRIVER: 403,
        INVALID_PAYMENT_METHOD: 422,
        PAYMENT_NOT_PENDING: 409,
      };
      return reply.status(statusMap[result.error] ?? 422).send({
        error: result.error,
        message: result.message,
      });
    }

    // Notify rider that cash payment was confirmed
    const trip = await prisma.trip.findUnique({ where: { id: tripId }, select: { riderId: true, fareEstimate: true } });
    if (trip) {
      void notifyUser(prisma, trip.riderId, {
        type: 'PAYMENT_CONFIRMED',
        title: 'Payment received',
        body: `Your cash payment of ${Number(trip.fareEstimate).toFixed(2)} DA was confirmed by the driver. Thank you!`,
        data: { tripId, paymentId: result.paymentId },
      });
    }

    return reply.send({
      confirmed: true,
      paymentId: result.paymentId,
      driverEarning: result.driverEarning,
      wasLate: result.wasLate,
      message: result.wasLate
        ? 'Payment confirmed (late — this affects your performance score)'
        : 'Payment confirmed successfully',
    });
  });

  // GET /payments/pending — driver's unconfirmed cash payments
  fastify.get('/pending', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId, role } = (request as { user: { userId: string; role: string } }).user;

    if (role !== 'DRIVER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only drivers can view pending payments' });
    }

    const driverProfile = await prisma.driverProfile.findUnique({ where: { userId } });
    if (!driverProfile) {
      return reply.status(404).send({ error: 'DRIVER_PROFILE_NOT_FOUND' });
    }

    const pendingPayments = await getDriverPendingPayments(prisma, driverProfile.id);

    return reply.send({
      pendingPayments,
      count: pendingPayments.length,
      totalUncollected: pendingPayments.reduce(
        (sum, p) => sum + Number(p.trip.fareFinal ?? p.trip.fareEstimate ?? 0),
        0,
      ),
    });
  });

  // POST /payments/:tripId/retry — rider retries a PENDING wallet payment
  // (audit 2026-12-26 T-02: completion no longer rolls back on a short wallet;
  // the rider tops up and settles the obligation here).
  fastify.post('/:tripId/retry', { preHandler: [authenticate] }, async (request, reply) => {
    const { tripId } = request.params as { tripId: string };
    const { userId, role } = (request as { user: { userId: string; role: string } }).user;
    if (role !== 'RIDER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only riders can retry their payment' });
    }
    const result = await retryPendingWalletPayment(prisma, { tripId, riderId: userId });
    if ('error' in result) {
      const statusMap: Record<string, number> = {
        TRIP_NOT_FOUND: 404,
        PAYMENT_NOT_FOUND: 404,
        FORBIDDEN: 403,
        TRIP_NOT_COMPLETED: 409,
        PAYMENT_NOT_PENDING: 409,
        ALREADY_CONFIRMED: 409,
        INVALID_PAYMENT_METHOD: 422,
        INSUFFICIENT_WALLET_BALANCE: 402,
      };
      return reply.status(statusMap[result.error] ?? 422).send({ error: result.error, message: result.message });
    }
    return reply.send(result);
  });

  // POST /payments/:tripId/method — rider switches a PENDING payment method
  // WALLET→CASH (driver collects) or CASH→WALLET (charged immediately).
  fastify.post('/:tripId/method', { preHandler: [authenticate] }, async (request, reply) => {
    const { tripId } = request.params as { tripId: string };
    const { userId, role } = (request as { user: { userId: string; role: string } }).user;
    if (role !== 'RIDER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only riders can change their payment method' });
    }
    const parsed = z.object({ method: z.enum(['CASH', 'WALLET']) }).safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }
    const result = await switchPendingPaymentMethod(prisma, { tripId, riderId: userId, method: parsed.data.method });
    if ('error' in result) {
      const statusMap: Record<string, number> = {
        TRIP_NOT_FOUND: 404,
        PAYMENT_NOT_FOUND: 404,
        FORBIDDEN: 403,
        TRIP_NOT_COMPLETED: 409,
        PAYMENT_NOT_PENDING: 409,
        ALREADY_CONFIRMED: 409,
        INVALID_PAYMENT_METHOD: 422,
        INSUFFICIENT_WALLET_BALANCE: 402,
      };
      return reply.status(statusMap[result.error] ?? 422).send({ error: result.error, message: result.message });
    }
    if (result.method === 'CASH') {
      const trip = await prisma.trip.findUnique({
        where: { id: tripId },
        select: { driver: { select: { userId: true } } },
      });
      if (trip?.driver?.userId) {
        void notifyUser(prisma, trip.driver.userId, {
          type: 'PAYMENT_METHOD_CHANGED',
          title: 'Collect cash payment',
          body: 'The rider switched to cash payment for this trip. Please collect and confirm it.',
          data: { tripId },
        });
      }
    }
    return reply.send(result);
  });

  // GET /payments/:tripId — payment summary (only the trip's rider, driver, or staff)
  fastify.get('/:tripId', { preHandler: [authenticate] }, async (request, reply) => {
    const { tripId } = request.params as { tripId: string };
    const { userId, role } = (request as { user: { userId: string; role: string } }).user;
    const trip = await prisma.trip.findUnique({
      where: { id: tripId },
      select: { riderId: true, driver: { select: { userId: true } } },
    });
    if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });
    const isOwner =
      role === 'ADMIN' ||
      role === 'DISPATCHER' ||
      trip.riderId === userId ||
      trip.driver?.userId === userId;
    if (!isOwner) return reply.status(403).send({ error: 'FORBIDDEN' });
    const summary = await getTripPaymentSummary(prisma, tripId);
    if (!summary) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });
    }
    return reply.send(summary);
  });

  // POST /payments/:tripId/refund — admin refund
  fastify.post('/:tripId/refund', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const { tripId } = request.params as { tripId: string };
    const bodySchema = z.object({
      amount: z.number().positive().optional(),
    });
    const parseResult = bodySchema.safeParse(request.body ?? {});
    const amount = parseResult.success ? parseResult.data.amount : undefined;

    const result = await refundTrip(prisma, tripId, amount);
    if (!result.refunded) {
      return reply.status(422).send({ error: 'REFUND_FAILED', message: result.error ?? 'Unknown error' });
    }
    return reply.send({ refunded: true });
  });
};
