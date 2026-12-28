/**
 * fleet.routes.ts — ADR-0019 Fleet Scooters (Algeria, wallet-only)
 *
 * Self-service dockless scooters: nearby lookup, QR unlock → active ride,
 * per-minute wallet charge on end. Fleet vehicles are admin-managed.
 *
 * Endpoints:
 *  GET  /fleet/vehicles/nearby?lat&lng&radiusKm   rider: available vehicles
 *  POST /fleet/vehicles/:id/unlock                rider: start ride
 *  GET  /fleet/rides/active                       rider: current ride
 *  POST /fleet/rides/:id/end                      rider: end + charge wallet
 *  POST /admin/fleet/vehicles                     admin: add vehicle
 *  GET  /admin/fleet/vehicles                     admin: list all
 */

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { FeatureFlagService } from '../services/feature-flags.service.js';
import { LedgerDirection, postWalletMovement } from '../services/ledger.service.js';
import { ConflictError } from '../utils/app-error.js';
import { isPointInZone } from '../utils/geo.js';

const PER_MINUTE_DZD = 25; // fleet pricing (wallet-only)
const UNLOCK_FEE_DZD = 50;

const endRideSchema = z.object({
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

const vehicleSchema = z.object({
  type: z.enum(['SCOOTER', 'BICYCLE']),
  qrCode: z.string().min(3).max(50),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  batteryLevel: z.number().int().min(0).max(100).optional(),
  cityId: z.string().optional(),
});

const parkingZoneSchema = z.object({
  name: z.string().min(2).max(80),
  cityId: z.string().optional().nullable(),
  zoneGeo: z.string().min(10).max(50_000), // GeoJSON polygon
  capacity: z.number().int().min(1).max(10_000).optional(),
  isActive: z.boolean().optional(),
});

export const fleetRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma, redis, authenticate, authorize } = fastify as unknown as {
    prisma: import('@prisma/client').PrismaClient;
    redis: import('ioredis').default;
    authenticate: (req: unknown) => void;
    authorize: (roles: string[]) => (req: unknown) => void;
  };
  const flags = new FeatureFlagService(redis);
  const requireFlag = async (): Promise<boolean> => flags.isEnabled('fleet_sharing');

  // GET /fleet/vehicles/nearby — available vehicles near a point
  fastify.get('/fleet/vehicles/nearby', { preHandler: [authenticate] }, async (request, reply) => {
    if (!(await requireFlag())) {
      return reply.status(403).send({ error: 'FEATURE_DISABLED', message: 'Fleet sharing is not enabled' });
    }
    const query = request.query as { lat?: string; lng?: string; radiusKm?: string };
    const lat = Number(query.lat);
    const lng = Number(query.lng);
    const radiusKm = Math.min(20, Number(query.radiusKm) || 5);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'lat/lng required' });
    }
    const vehicles = await prisma.fleetVehicle.findMany({
      where: { status: 'AVAILABLE', lat: { not: null }, lng: { not: null } },
      take: 200,
    });
    // Simple haversine filter (fleet sizes are small; PostGIS ST_DWithin in V3)
    const R = 6371;
    const toRad = (d: number) => (d * Math.PI) / 180;
    const nearby = vehicles.filter((v) => {
      const dLat = toRad((v.lat ?? 0) - lat);
      const dLng = toRad((v.lng ?? 0) - lng);
      const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat)) * Math.cos(toRad(v.lat ?? 0)) * Math.sin(dLng / 2) ** 2;
      const dist = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      return dist <= radiusKm;
    });
    return reply.send({ vehicles: nearby });
  });

  // POST /fleet/vehicles/:id/unlock — start ride
  fastify.post('/fleet/vehicles/:id/unlock', { preHandler: [authenticate] }, async (request, reply) => {
    const { role, userId } = request.user as { role: string; userId: string };
    if (role !== 'RIDER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only riders unlock vehicles' });
    }
    if (!(await requireFlag())) {
      return reply.status(403).send({ error: 'FEATURE_DISABLED', message: 'Fleet sharing is not enabled' });
    }
    const { id } = request.params as { id: string };

    // One active fleet ride per rider
    const activeRide = await prisma.fleetRide.findFirst({ where: { userId, status: 'ACTIVE' } });
    if (activeRide) {
      return reply.status(409).send({ error: 'ACTIVE_RIDE_EXISTS', message: 'You already have an active ride' });
    }

    const vehicle = await prisma.fleetVehicle.findUnique({ where: { id } });
    if (!vehicle || vehicle.status !== 'AVAILABLE') {
      return reply.status(409).send({ error: 'VEHICLE_UNAVAILABLE', message: 'Vehicle not available' });
    }

    // G4: parking-zone enforcement — when zones are configured, an available
    // vehicle must sit inside an active zone to unlock (graceful: no zones ⇒
    // legacy behavior preserved).
    if (vehicle.lat != null && vehicle.lng != null) {
      const zones = await prisma.parkingZone.findMany({ where: { isActive: true }, select: { id: true, zoneGeo: true } });
      if (zones.length > 0) {
        const inside = zones.filter((zone) => isPointInZone({ lat: vehicle.lat!, lng: vehicle.lng! }, zone.zoneGeo));
        if (inside.length === 0) {
          return reply.status(422).send({ error: 'OUTSIDE_PARKING_ZONE', message: 'Vehicle is outside an active parking zone' });
        }
        // Auto-tag the zone for inventory visibility
        if (vehicle.parkingZoneId !== inside[0].id) {
          await prisma.fleetVehicle.update({ where: { id }, data: { parkingZoneId: inside[0].id } });
        }
      }
    }

    // Wallet-only: unlock fee charged instantly
    const wallet = await prisma.wallet.findUnique({ where: { userId } });
    if (!wallet || Number(wallet.balance) < UNLOCK_FEE_DZD) {
      return reply.status(402).send({ error: 'INSUFFICIENT_BALANCE', message: `Top up wallet (need ${UNLOCK_FEE_DZD} DA unlock fee)` });
    }

    const ride = await prisma.$transaction(async (tx) => {
      // Atomic claim: only one rider can take an AVAILABLE vehicle (stress-
      // tested: two concurrent unlocks both passed the read — the claim must
      // be a conditional update).
      const claimed = await tx.fleetVehicle.updateMany({
        where: { id, status: 'AVAILABLE' },
        data: { status: 'IN_USE' },
      });
      if (claimed.count === 0) {
        throw new ConflictError('Vehicle not available', 'VEHICLE_UNAVAILABLE');
      }
      const updatedWallet = await tx.wallet.update({
        where: { userId },
        data: { balance: { decrement: UNLOCK_FEE_DZD } },
      });
      const walletTx = await tx.walletTransaction.create({
        data: {
          walletId: updatedWallet.id,
          type: 'FLEET_UNLOCK',
          amount: -UNLOCK_FEE_DZD,
          balanceAfter: Number(updatedWallet.balance),
          description: `Fleet unlock ${vehicle.qrCode}`,
        },
      });
      await postWalletMovement(tx, {
        walletTxId: walletTx.id,
        userId,
        amount: UNLOCK_FEE_DZD,
        type: 'FLEET_UNLOCK',
        direction: LedgerDirection.DEBIT,
        refType: 'FleetVehicle',
        refId: id,
      });
      return tx.fleetRide.create({
        data: { vehicleId: id, userId, status: 'ACTIVE' },
      });
    });
    return reply.status(201).send({ ride, unlockFee: UNLOCK_FEE_DZD, perMinute: PER_MINUTE_DZD });
  });

  // ── G4: parking zones ─────────────────────────────────────────
  // GET /fleet/parking-zones — active zones (rider + admin visibility)
  fastify.get('/fleet/parking-zones', { preHandler: [authenticate] }, async (_request, reply) => {
    const zones = await prisma.parkingZone.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      take: 100,
    });
    return reply.send({ zones });
  });

  // POST /fleet/admin/parking-zones — create zone (admin)
  fastify.post('/fleet/admin/parking-zones', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const parse = parkingZoneSchema.safeParse(request.body);
    if (!parse.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parse.error.flatten() });
    }
    // Validate the GeoJSON parses as a polygon before persisting
    const probe = JSON.parse(parse.data.zoneGeo);
    const geometry = probe?.type === 'Feature' ? probe.geometry : probe;
    if (geometry?.type !== 'Polygon') {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'zoneGeo must be a GeoJSON Polygon' });
    }
    const zone = await prisma.parkingZone.create({
      data: {
        name: parse.data.name,
        cityId: parse.data.cityId ?? null,
        zoneGeo: parse.data.zoneGeo,
        capacity: parse.data.capacity ?? 10,
        isActive: parse.data.isActive ?? true,
      },
    });
    return reply.status(201).send({ zone });
  });

  // PATCH /fleet/admin/parking-zones/:id — update zone (admin)
  fastify.patch('/fleet/admin/parking-zones/:id', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parse = parkingZoneSchema.partial().safeParse(request.body);
    if (!parse.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parse.error.flatten() });
    }
    const zone = await prisma.parkingZone.update({ where: { id }, data: parse.data });
    return reply.send({ zone });
  });

  // DELETE /fleet/admin/parking-zones/:id — remove zone (admin)
  fastify.delete('/fleet/admin/parking-zones/:id', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    await prisma.parkingZone.delete({ where: { id } });
    // Vehicles auto-tagged to the zone lose their tag
    await prisma.fleetVehicle.updateMany({ where: { parkingZoneId: id }, data: { parkingZoneId: null } });
    return reply.send({ deleted: true });
  });

  // GET /fleet/rides/active — rider's current ride
  fastify.get('/fleet/rides/active', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const ride = await prisma.fleetRide.findFirst({
      where: { userId, status: 'ACTIVE' },
      include: { vehicle: true },
    });
    return reply.send({ ride });
  });

  // POST /fleet/rides/:id/end — end + charge per minute
  // The ride ALWAYS ends: a short wallet becomes negative debt instead of
  // blocking the end and stranding the rider with a running meter (audit
  // 2026-12-26 V-07). Optional fresh GPS coordinates update the vehicle's
  // parked position; ending outside a parking zone flags the vehicle for
  // review rather than trapping the rider.
  fastify.post('/fleet/rides/:id/end', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const { id } = request.params as { id: string };
    const parsedBody = endRideSchema.safeParse(request.body ?? {});
    if (!parsedBody.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parsedBody.error.flatten() });
    }
    const endLat = parsedBody.data.lat;
    const endLng = parsedBody.data.lng;
    const ride = await prisma.fleetRide.findUnique({ where: { id }, include: { vehicle: true } });
    if (!ride || ride.userId !== userId || ride.status !== 'ACTIVE') {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'Active ride not found' });
    }

    const minutes = Math.max(1, Math.ceil((Date.now() - ride.startedAt.getTime()) / 60000));
    const fare = minutes * PER_MINUTE_DZD;

    let parkingReview = false;
    if (endLat !== undefined && endLng !== undefined) {
      const zones = await prisma.parkingZone.findMany({ where: { isActive: true }, select: { id: true, zoneGeo: true } });
      if (zones.length > 0) {
        parkingReview = !zones.some((zone) => isPointInZone({ lat: endLat, lng: endLng }, zone.zoneGeo));
      }
    }

    try {
      const result = await prisma.$transaction(async (tx) => {
        // Atomic claim: only one end request may transition this ride (double-
        // debit / vehicle-release race otherwise).
        const claimed = await tx.fleetRide.updateMany({
          where: { id, userId, status: { in: ['ACTIVE', 'IN_PROGRESS'] } },
          data: { status: 'ENDED', endedAt: new Date(), minutes, fare },
        });
        if (claimed.count === 0) {
          throw new ConflictError('Ride already ended', 'ALREADY_ENDED');
        }
        const wallet = await tx.wallet.upsert({
          where: { userId },
          create: { userId, balance: -fare },
          update: { balance: { decrement: fare } },
        });
        const walletTx = await tx.walletTransaction.create({
          data: {
            walletId: wallet.id,
            type: 'FLEET_RIDE',
            amount: -fare,
            balanceAfter: Number(wallet.balance),
            description: `Fleet ride ${ride.vehicle.qrCode} (${minutes} min)`,
            reference: ride.id,
          },
        });
        await postWalletMovement(tx, {
          walletTxId: walletTx.id,
          userId,
          amount: fare,
          type: 'FLEET_RIDE',
          direction: LedgerDirection.DEBIT,
          refType: 'FleetRide',
          refId: ride.id,
        });
        await tx.fleetVehicle.update({
          where: { id: ride.vehicleId },
          data: {
            status: parkingReview ? 'PARKING_REVIEW' : 'AVAILABLE',
            ...(endLat !== undefined && endLng !== undefined ? { lat: endLat, lng: endLng } : {}),
          },
        });
        return tx.fleetRide.update({
          where: { id },
          // paymentId links the ride to the wallet charge that was just made
          // (there is no Payment row for fleet rides - Payment is trip-only).
          data: { paymentId: walletTx.id },
        });
      });
      const walletAfter = await prisma.wallet.findUnique({ where: { userId }, select: { balance: true } });
      const balance = Number(walletAfter?.balance ?? 0);
      return reply.send({
        ride: result,
        walletBalance: balance,
        outstandingDebt: Math.max(0, -balance),
        parkingReview,
      });
    } catch (err) {
      if (err instanceof ConflictError) {
        return reply.status(409).send({ error: err.code, message: err.message });
      }
      throw err;
    }
  });

  // POST /fleet/admin/vehicles — admin adds a vehicle
  fastify.post('/fleet/admin/vehicles', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const parseResult = vehicleSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }
    const data = parseResult.data;
    const vehicle = await prisma.fleetVehicle.create({
      data: {
        type: data.type,
        qrCode: data.qrCode,
        ...(data.lat !== undefined ? { lat: data.lat } : {}),
        ...(data.lng !== undefined ? { lng: data.lng } : {}),
        ...(data.batteryLevel !== undefined ? { batteryLevel: data.batteryLevel } : {}),
        ...(data.cityId !== undefined ? { cityId: data.cityId } : {}),
      },
    });
    return reply.status(201).send({ vehicle });
  });

  // GET /fleet/admin/vehicles — admin list
  fastify.get('/fleet/admin/vehicles', { preHandler: [authorize(['ADMIN'])] }, async (_request, reply) => {
    const vehicles = await prisma.fleetVehicle.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
    return reply.send({ vehicles });
  });
};
