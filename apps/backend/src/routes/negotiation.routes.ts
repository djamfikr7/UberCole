/**
 * negotiation.routes.ts — inDrive-style fare bargaining (ADR-0017 / CompetitiveFeatures §3)
 *
 * Endpoints:
 *  POST /negotiation/offers              — rider posts a fare offer
 *  GET  /negotiation/offers/:id          — offer detail (role-scoped responses)
 *  POST /negotiation/offers/:id/accept   — driver: accept offered amount;
 *                                           rider: pick a response → creates Trip
 *  POST /negotiation/offers/:id/counter  — driver: counter-offer
 *  POST /negotiation/offers/:id/withdraw — rider: withdraw open offer
 *  GET  /negotiation/floor               — suggested floor for a route (rider pre-offer)
 *
 * Realtime: responses/acceptance are published to `negotiation:events` (Redis)
 * and forwarded to Socket.IO rooms by the negotiation worker's realtime bridge.
 */

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { FeatureFlagService } from '../services/feature-flags.service.js';
import {
  createNegotiationOffer,
  respondToOffer,
  acceptOfferResponse,
  withdrawOffer,
  computeFloor,
} from '../services/negotiation.service.js';

const vehicleTypeSchema = z.enum(['ECONOMY', 'COMFORT', 'PREMIUM', 'XL', 'LUX', 'BIKE']);

const createOfferSchema = z.object({
  pickupLat: z.number().min(-90).max(90),
  pickupLng: z.number().min(-180).max(180),
  pickupAddress: z.string().min(3).max(500),
  destinationLat: z.number().min(-90).max(90),
  destinationLng: z.number().min(-180).max(180),
  destinationAddress: z.string().min(3).max(500),
  vehicleType: vehicleTypeSchema.default('ECONOMY'),
  paymentMethod: z.enum(['CASH', 'WALLET']).default('CASH'),
  offeredAmount: z.number().positive(),
});

const counterSchema = z.object({
  amount: z.number().positive(),
});

const acceptResponseSchema = z.object({
  responseId: z.string().min(1),
});

export const negotiationRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma, redis, queues, authenticate } = fastify as unknown as {
    prisma: import('@prisma/client').PrismaClient;
    redis: import('ioredis').default;
    queues: { negotiation: { add: (name: string, data: object, opts?: object) => Promise<unknown> } };
    authenticate: (req: unknown) => void;
  };
  const flags = new FeatureFlagService(redis);

  const featureEnabled = async (): Promise<boolean> => flags.isEnabled('negotiable_pricing');

  /** Resolve the DriverProfile id for a driver user (REST has no decorator for it). */
  const resolveDriverProfileId = async (userId: string): Promise<string | null> => {
    const profile = await prisma.driverProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    return profile?.id ?? null;
  };

  // POST /offers — rider posts a fare offer
  fastify.post('/offers', { preHandler: [authenticate] }, async (request, reply) => {
    if ((request.user as { role: string }).role !== 'RIDER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only riders can post fare offers' });
    }
    if (!(await featureEnabled())) {
      return reply.status(403).send({ error: 'FEATURE_DISABLED', message: 'Negotiable pricing is not enabled' });
    }

    const parseResult = createOfferSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }

    const riderId = (request.user as { userId: string }).userId;
    const data = parseResult.data;

    const result = await createNegotiationOffer(prisma, {
      riderId,
      pickupLat: data.pickupLat,
      pickupLng: data.pickupLng,
      pickupAddress: data.pickupAddress,
      destinationLat: data.destinationLat,
      destinationLng: data.destinationLng,
      destinationAddress: data.destinationAddress,
      vehicleType: data.vehicleType,
      paymentMethod: data.paymentMethod,
      offeredAmount: data.offeredAmount,
    });

    // Fan out to eligible drivers via the negotiation worker (needs Socket.IO)
    await queues.negotiation.add('fanout', { offerId: result.offerId });

    return reply.status(201).send({
      offerId: result.offerId,
      floorAmount: result.floorAmount,
      algorithmicFare: result.algorithmicFare,
      expiresAt: result.expiresAt,
      ttlMs: 60_000,
    });
  });

  // GET /offers/:id — role-scoped offer detail
  fastify.get('/offers/:id', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const user = request.user as { userId: string; role: string };

    const offer = await prisma.negotiationOffer.findUnique({
      where: { id },
      include: {
        responses: { orderBy: { respondedAt: 'asc' } },
      },
    });
    if (!offer) {
      return reply.status(404).send({ error: 'OFFER_NOT_FOUND', message: 'Fare offer not found' });
    }

    const isRider = offer.riderId === user.userId;
    const isAdmin = ['ADMIN', 'DISPATCHER'].includes(user.role);

    // Driver views: offer summary + own response only. Default-deny (A-02):
    // any other role (MERCHANT, unaffiliated RIDER, …) gets 403 instead of
    // silently falling into the driver branch.
    if (!isRider && !isAdmin) {
      if (user.role !== 'DRIVER') {
        return reply.status(403).send({ error: 'FORBIDDEN', message: 'Insufficient permissions' });
      }
      const driverProfileId = await resolveDriverProfileId(user.userId);
      const ownResponse = driverProfileId
        ? offer.responses.find((r) => r.driverId === driverProfileId) ?? null
        : null;
      return reply.send({
        offer: {
          id: offer.id,
          pickupAddress: offer.pickupAddress,
          destinationAddress: offer.destinationAddress,
          vehicleType: offer.vehicleType,
          paymentMethod: offer.paymentMethod,
          offeredAmount: Number(offer.offeredAmount),
          // floorAmount is intentionally omitted for drivers (internal floor).
          status: offer.status,
          expiresAt: offer.expiresAt,
        },
        myResponse: ownResponse
          ? { id: ownResponse.id, type: ownResponse.type, amount: Number(ownResponse.amount), status: ownResponse.status }
          : null,
      });
    }

    // Rider/admin view: attach driver cards to responses
    const driverIds = offer.responses.map((r) => r.driverId);
    const drivers = driverIds.length > 0
      ? await prisma.driverProfile.findMany({
          where: { id: { in: driverIds } },
          select: {
            id: true,
            ratingAvg: true,
            user: { select: { id: true, fullName: true } },
            activeVehicle: { select: { make: true, model: true, color: true } },
          },
        })
      : [];
    const driverMap = new Map(drivers.map((d) => [d.id, d]));

    return reply.send({
      offer: {
        id: offer.id,
        pickupAddress: offer.pickupAddress,
        destinationAddress: offer.destinationAddress,
        vehicleType: offer.vehicleType,
        paymentMethod: offer.paymentMethod,
        offeredAmount: Number(offer.offeredAmount),
        floorAmount: Number(offer.floorAmount),
        status: offer.status,
        expiresAt: offer.expiresAt,
        tripId: offer.tripId,
      },
      responses: offer.responses.map((r) => ({
        id: r.id,
        type: r.type,
        amount: Number(r.amount),
        status: r.status,
        respondedAt: r.respondedAt,
        driver: r.status === 'PENDING' || isAdmin
          ? (() => {
              const d = driverMap.get(r.driverId);
              return d
                ? { userId: d.user.id, fullName: d.user.fullName, ratingAvg: d.ratingAvg, vehicle: d.activeVehicle ? `${d.activeVehicle.make} ${d.activeVehicle.model} (${d.activeVehicle.color})` : null }
                : null;
            })()
          : null,
      })),
    });
  });

  // POST /offers/:id/counter — driver counter-offer
  fastify.post('/offers/:id/counter', { preHandler: [authenticate] }, async (request, reply) => {
    if ((request.user as { role: string }).role !== 'DRIVER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only drivers can counter offers' });
    }
    const { id } = request.params as { id: string };
    const parseResult = counterSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }
    const driverProfileId = await resolveDriverProfileId((request.user as { userId: string }).userId);
    if (!driverProfileId) {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Driver profile not found' });
    }

    const result = await respondToOffer(prisma, redis, {
      offerId: id,
      driverId: driverProfileId,
      type: 'COUNTER',
      amount: parseResult.data.amount,
    });
    return reply.status(201).send({ responseId: result.responseId, type: result.type, amount: result.amount });
  });

  // POST /offers/:id/accept — driver accepts OR rider picks a response
  fastify.post('/offers/:id/accept', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const user = request.user as { userId: string; role: string };

    if (user.role === 'DRIVER') {
      const driverProfileId = await resolveDriverProfileId(user.userId);
      if (!driverProfileId) {
        return reply.status(403).send({ error: 'FORBIDDEN', message: 'Driver profile not found' });
      }
      const result = await respondToOffer(prisma, redis, {
        offerId: id,
        driverId: driverProfileId,
        type: 'ACCEPT',
      });
      return reply.status(201).send({ responseId: result.responseId, type: result.type, amount: result.amount });
    }

    if (user.role === 'RIDER') {
      const parseResult = acceptResponseSchema.safeParse(request.body);
      if (!parseResult.success) {
        return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
      }
      const result = await acceptOfferResponse(prisma, redis, {
        offerId: id,
        riderId: user.userId,
        responseId: parseResult.data.responseId,
      });
      return reply.send({
        tripId: result.tripId,
        agreedAmount: result.agreedAmount,
        status: 'MATCHED',
      });
    }

    return reply.status(403).send({ error: 'FORBIDDEN', message: 'Insufficient permissions' });
  });

  // POST /offers/:id/withdraw — rider withdraws
  fastify.post('/offers/:id/withdraw', { preHandler: [authenticate] }, async (request, reply) => {
    const user = request.user as { userId: string; role: string };
    if (user.role !== 'RIDER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only riders can withdraw offers' });
    }
    const { id } = request.params as { id: string };
    await withdrawOffer(prisma, redis, { offerId: id, riderId: user.userId });
    return reply.send({ withdrawn: true });
  });

  // GET /floor — suggested floor + algorithmic fare for a route
  fastify.get('/floor', { preHandler: [authenticate] }, async (request, reply) => {
    if ((request.user as { role: string }).role !== 'RIDER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only riders can view fare floors' });
    }
    if (!(await featureEnabled())) {
      return reply.status(403).send({ error: 'FEATURE_DISABLED', message: 'Negotiable pricing is not enabled' });
    }
    const query = request.query as {
      pickupLat?: string;
      pickupLng?: string;
      destinationLat?: string;
      destinationLng?: string;
      vehicleType?: string;
    };
    const parsed = createOfferSchema.pick({
      pickupLat: true,
      pickupLng: true,
      destinationLat: true,
      destinationLng: true,
      vehicleType: true,
    }).safeParse({
      pickupLat: Number(query.pickupLat),
      pickupLng: Number(query.pickupLng),
      destinationLat: Number(query.destinationLat),
      destinationLng: Number(query.destinationLng),
      vehicleType: query.vehicleType ?? 'ECONOMY',
    });
    if (!parsed.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }

    const riderId = (request.user as { userId: string }).userId;
    const riderTripCount = await prisma.trip.count({
      where: { riderId, status: 'COMPLETED' },
    });

    const result = await computeFloor(prisma, { ...parsed.data, riderTripCount });
    return reply.send(result);
  });
};
