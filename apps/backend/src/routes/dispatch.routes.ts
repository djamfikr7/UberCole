/**
 * UberCole Dispatch Operations Routes
 *
 * Extended dispatcher endpoints for the operations console:
 *  GET  /dispatch/drivers       — fleet list with status/location/rating
 *  GET  /dispatch/metrics       — real-time KPIs (active trips, avg wait, supply/demand)
 *  GET  /dispatch/alerts        — generated alerts (stuck trips, long waits, offline drivers)
 *  POST /dispatch/alerts/:id/acknowledge — mark an alert acknowledged
 *  POST /dispatch/broadcast     — send a broadcast notification to drivers
 *  GET  /dispatch/reports       — daily shift reports
 *  GET  /dispatch/zones         — list all surge zones
 *  POST /dispatch/zones         — create a surge zone
 *  PATCH /dispatch/zones/:id    — update a surge zone
 *
 * All endpoints require DISPATCHER or ADMIN role.
 */

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { DriverStatus } from '@prisma/client';
import { ACTIVE_TRIP_STATUSES, activeSince } from '../services/trip-status.js';
import { claimTripDriver, releaseDriverIfIdle, transitionTrip } from '../services/trip-state-machine.js';
import { removeDemand } from '../services/surge.service.js';
import { notifyUser } from '../services/notification.service.js';
import { emitDispatchAlert, emitDriverStatus, emitMatchFound, emitTripStatus } from '../realtime/socket.handlers.js';

const ALERT_ACK_ACTION = 'DISPATCH_ALERT_ACK';

export const dispatchRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma, redis, authorize } = fastify as unknown as {
    prisma: import('@prisma/client').PrismaClient;
    redis: import('ioredis').default;
    authorize: (roles: string[]) => (req: unknown) => void;
  };

  const guard = { preHandler: [authorize(['DISPATCHER', 'ADMIN'])] };

  // GET /dispatch/drivers — fleet list (honors ?status= when given; the
  // dispatcher assign panel requests ?status=ONLINE so offline drivers are
  // not offered — audit 2026-09-16 D6)
  fastify.get('/drivers', guard, async (request, reply) => {
    const { status } = (request.query ?? {}) as { status?: DriverStatus };
    const VALID_DRIVER_STATUSES: readonly DriverStatus[] = ['ONLINE', 'OFFLINE', 'BUSY', 'ON_TRIP', 'SUSPENDED_TEMPORARY', 'SUSPENDED_PERMANENT'];
    const where = status != null && VALID_DRIVER_STATUSES.includes(status) ? { status } : {};
    const profiles = await prisma.driverProfile.findMany({
      where,
      include: {
        user: { select: { id: true, fullName: true, phone: true } },
        activeVehicle: { select: { make: true, model: true, plateNumber: true, type: true, color: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });

    const drivers = profiles.map((p) => ({
      id: p.id,
      status: p.status,
      user: { fullName: p.user?.fullName ?? 'Unknown', phone: p.user?.phone ?? null },
      vehicle: p.activeVehicle
        ? { make: p.activeVehicle.make, model: p.activeVehicle.model, plate: p.activeVehicle.plateNumber }
        : null,
      currentLat: p.currentLat,
      currentLng: p.currentLng,
      rating: Number(p.ratingAvg),
      totalTrips: p.totalTrips,
      tripsToday: p.completedTrips30d, // approximation
    }));

    return reply.send({ drivers });
  });

  // GET /dispatch/metrics — real-time KPIs
  fastify.get('/metrics', guard, async (_request, reply) => {
    const now = new Date();
    const fiveMinAgo = new Date(now.getTime() - 5 * 60 * 1000);

    // Queue definition (audit 2026-09-16 C2): only UNMATCHED trips requested
    // in the last 15 min. Terminal NO_DRIVER_FOUND rows are history, not a
    // queue, and unbounded counts poisoned the KPI (49,797 junk on staging).
    const fifteenMinAgo = new Date(now.getTime() - 15 * 60 * 1000);
    const [activeTrips, onlineDrivers, busyDrivers, recentRequests, completedToday] = await Promise.all([
      prisma.trip.count({
        where: {
          OR: [
            { status: { in: [...ACTIVE_TRIP_STATUSES.filter((s) => s !== 'SCHEDULED')] }, requestedAt: { gte: activeSince() } },
            { status: 'SCHEDULED', scheduledFor: { gte: now } },
          ],
        },
      }),
      prisma.driverProfile.count({ where: { status: 'ONLINE' } }),
      prisma.driverProfile.count({ where: { status: 'BUSY' } }),
      prisma.trip.count({ where: { status: { in: ['REQUESTED', 'MATCHING'] }, requestedAt: { gte: fifteenMinAgo } } }),
      prisma.trip.count({ where: { status: 'COMPLETED', completedAt: { gte: new Date(now.getFullYear(), now.getMonth(), now.getDate()) } } }),
    ]);

    // Average wait time for currently-waiting trips (same window as the queue)
    const waitingTrips = await prisma.trip.findMany({
      where: { status: { in: ['REQUESTED', 'MATCHING'] }, requestedAt: { gte: fifteenMinAgo } },
      select: { requestedAt: true },
      take: 50,
    });
    const avgWaitSec = waitingTrips.length > 0
      ? waitingTrips.reduce((sum, t) => sum + (now.getTime() - t.requestedAt.getTime()) / 1000, 0) / waitingTrips.length
      : 0;

    const totalSupply = onlineDrivers + busyDrivers;
    const demand = activeTrips + recentRequests;
    const supplyDemandRatio = demand > 0 ? Math.round((totalSupply / demand) * 100) : 100;

    return reply.send({
      activeTrips,
      onlineDrivers,
      busyDrivers,
      waitingRequests: recentRequests,
      completedToday,
      avgWaitSeconds: Math.round(avgWaitSec),
      supplyDemandRatio,
    });
  });

  // Alert acknowledgement state is persisted in AuditLog (no shared in-memory Set).
  const getAcknowledgedAlertIds = async (): Promise<Set<string>> => {
    const logs = await prisma.auditLog.findMany({
      where: { action: ALERT_ACK_ACTION },
      select: { resourceId: true },
      orderBy: { createdAt: 'desc' },
      take: 1000,
    });
    return new Set(logs.map((l) => l.resourceId).filter((id): id is string => id != null));
  };

  // GET /dispatch/alerts — generated from current trip/driver state
  fastify.get('/alerts', guard, async (_request, reply) => {
    const now = new Date();
    const threeMinAgo = new Date(now.getTime() - 3 * 60 * 1000);
    const tenMinAgo = new Date(now.getTime() - 10 * 60 * 1000);

    // Long-wait alerts: trips waiting > 3 minutes AND requested in the last
    // hour (audit 2026-09-16 C3: no upper bound surfaced month-old junk as
    // live "critical" incidents — e.g. "Long wait — 60000m").
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
    const longWaits = await prisma.trip.findMany({
      where: { status: { in: ['REQUESTED', 'MATCHING', 'NO_DRIVER_FOUND'] }, requestedAt: { lt: threeMinAgo, gte: oneHourAgo } },
      include: { rider: { select: { fullName: true } } },
      take: 10,
    });

    // Stuck trips: DRIVER_ARRIVING or ARRIVED for > 10 minutes
    const stuckTrips = await prisma.trip.findMany({
      where: { status: { in: ['DRIVER_ARRIVING', 'ARRIVED'] }, updatedAt: { lt: tenMinAgo } },
      include: { rider: { select: { fullName: true } }, driver: { include: { user: { select: { fullName: true } } } } },
      take: 10,
    });

    interface AlertItem {
      id: string;
      type: string;
      severity: 'critical' | 'warning' | 'info';
      title: string;
      message: string;
      tripId?: string;
      acknowledged: boolean;
      createdAt: string;
    }

    const acknowledgedAlerts = await getAcknowledgedAlertIds();

    const alerts: AlertItem[] = [];

    for (const t of longWaits) {
      const waitMin = Math.round((now.getTime() - t.requestedAt.getTime()) / 60000);
      const id = `long-wait-${t.id}`;
      alerts.push({
        id,
        type: 'LONG_WAIT',
        severity: waitMin > 5 ? 'critical' : 'warning',
        title: `Long wait — ${waitMin}m`,
        message: `Rider ${t.rider?.fullName ?? 'Unknown'} waiting since ${t.requestedAt.toLocaleTimeString()}. Pickup: ${t.pickupAddress}`,
        tripId: t.id,
        acknowledged: acknowledgedAlerts.has(id),
        createdAt: t.requestedAt.toISOString(),
      });
    }

    for (const t of stuckTrips) {
      const id = `stuck-${t.id}`;
      alerts.push({
        id,
        type: 'STUCK_TRIP',
        severity: 'critical',
        title: `Stuck trip — ${t.status.replace(/_/g, ' ')}`,
        message: `Driver ${t.driver?.user?.fullName ?? 'Unknown'} → Rider ${t.rider?.fullName ?? 'Unknown'}. Last update ${t.updatedAt.toLocaleTimeString()}`,
        tripId: t.id,
        acknowledged: acknowledgedAlerts.has(id),
        createdAt: t.updatedAt.toISOString(),
      });
    }

    // Sort: unacknowledged first, then by severity
    const sevOrder = { critical: 0, warning: 1, info: 2 };
    alerts.sort((a, b) => {
      if (a.acknowledged !== b.acknowledged) return a.acknowledged ? 1 : -1;
      return sevOrder[a.severity] - sevOrder[b.severity];
    });

    return reply.send({ alerts });
  });

  // POST /dispatch/alerts/:id/acknowledge — persisted, actor-scoped audit record.
  fastify.post('/alerts/:id/acknowledge', guard, async (request, reply) => {
    const { id } = request.params as { id: string };
    const dispatcherId = (request as { user: { userId: string } }).user.userId;
    const existing = await prisma.auditLog.findFirst({
      where: { action: ALERT_ACK_ACTION, resourceId: id },
      select: { adminId: true },
    });
    if (existing) {
      return reply.send({ message: 'Alert already acknowledged', id, acknowledgedBy: existing.adminId });
    }
    await prisma.auditLog.create({
      data: {
        adminId: dispatcherId,
        action: ALERT_ACK_ACTION,
        resource: 'DispatchAlert',
        resourceId: id,
        changes: { acknowledgedBy: dispatcherId },
      },
    });
    emitDispatchAlert({
      id,
      type: 'ALERT_ACKNOWLEDGED',
      acknowledged: true,
      acknowledgedBy: dispatcherId,
    });
    return reply.send({ message: 'Alert acknowledged', id, acknowledgedBy: dispatcherId });
  });

  // POST /dispatch/broadcast — send notification to drivers
  const broadcastSchema = z.object({
    title: z.string().min(1).max(200),
    body: z.string().min(1).max(1000),
    targetRole: z.enum(['RIDER', 'DRIVER', 'ALL']).default('DRIVER'),
  });

  fastify.post('/broadcast', guard, async (request, reply) => {
    const parseResult = broadcastSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }
    const { title, body, targetRole } = parseResult.data;

    const where: Record<string, unknown> = { status: 'ACTIVE' };
    if (targetRole === 'RIDER') where.role = 'RIDER';
    else if (targetRole === 'DRIVER') where.role = 'DRIVER';
    else where.role = { in: ['RIDER', 'DRIVER'] };

    const users = await prisma.user.findMany({ where, select: { id: true } });

    const notifications = users.map((u) => ({
      userId: u.id,
      type: 'SYSTEM' as const,
      title,
      body,
      data: { source: 'DISPATCH_BROADCAST' },
    }));

    if (notifications.length > 0) {
      await prisma.notification.createMany({ data: notifications });
    }

    // Audit log
    const dispatcherId = (request as { user: { userId: string } }).user.userId;
    await prisma.auditLog.create({
      data: {
        adminId: dispatcherId,
        action: 'DISPATCH_BROADCAST',
        resource: 'Notification',
        resourceId: `broadcast-${Date.now()}`,
        changes: { title, targetRole, recipientCount: users.length },
      },
    });

    return reply.send({ message: `Broadcast sent to ${users.length} users`, recipientCount: users.length });
  });

  // GET /dispatch/reports — daily shift reports
  fastify.get('/reports', guard, async (request, reply) => {
    const { days } = (request.query ?? {}) as { days?: string };
    const numDays = Math.min(parseInt(days ?? '7', 10) || 7, 90);

    const reports = [];
    const now = new Date();
    for (let i = 0; i < numDays; i++) {
      const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);

      const [totalTrips, completedTrips, cancelledTrips, revenue, activeDrivers] = await Promise.all([
        prisma.trip.count({ where: { createdAt: { gte: dayStart, lt: dayEnd } } }),
        prisma.trip.count({ where: { status: 'COMPLETED', completedAt: { gte: dayStart, lt: dayEnd } } }),
        prisma.trip.count({ where: { status: { in: ['CANCELLED_BY_RIDER', 'CANCELLED_BY_DRIVER', 'CANCELLED_BY_SYSTEM'] }, cancelledAt: { gte: dayStart, lt: dayEnd } } }),
        prisma.payment.aggregate({ where: { status: 'SUCCESS', createdAt: { gte: dayStart, lt: dayEnd } }, _sum: { amount: true } }),
        prisma.driverProfile.count({ where: { updatedAt: { gte: dayStart, lt: dayEnd }, status: { not: 'OFFLINE' } } }),
      ]);

      // Avg wait + fare from completed trips that day
      const completed = await prisma.trip.findMany({
        where: { status: 'COMPLETED', completedAt: { gte: dayStart, lt: dayEnd } },
        select: { fareFinal: true, matchedAt: true, requestedAt: true },
        take: 200,
      });

      const avgWait = completed.length > 0
        ? completed.reduce((s, t) => s + (t.matchedAt && t.requestedAt ? (t.matchedAt.getTime() - t.requestedAt.getTime()) / 1000 : 0), 0) / completed.length
        : 0;
      const avgFare = completed.length > 0
        ? completed.reduce((s, t) => s + Number(t.fareFinal ?? 0), 0) / completed.length
        : 0;

      // Real peak hour from completed-trip request times (audit 2026-09-16
      // C10: was hardcoded '18:00' for every non-zero day).
      const hourBuckets = new Array<number>(24).fill(0);
      for (const t of completed) hourBuckets[t.requestedAt.getHours()]++;
      const peakIdx = hourBuckets.indexOf(Math.max(...hourBuckets));
      const peakHour = completed.length > 0 ? `${String(peakIdx).padStart(2, '0')}:00` : '—';

      reports.push({
        date: dayStart.toISOString().split('T')[0],
        totalTrips,
        completedTrips,
        cancelledTrips,
        avgWaitSeconds: Math.round(avgWait),
        avgFare: Math.round(avgFare * 100) / 100,
        totalRevenue: Number(revenue._sum.amount ?? 0),
        activeDrivers,
        peakHour,
      });
    }

    return reply.send({ reports });
  });

  // ── Surge Zones (dispatcher-accessible) ──────────────────────────

  // GET /dispatch/zones — list all surge zones
  fastify.get('/zones', guard, async (_request, reply) => {
    const zones = await prisma.surgeZone.findMany({ orderBy: { createdAt: 'desc' } });
    return reply.send({ zones });
  });

  // POST /dispatch/zones — create a surge zone
  const zoneCreateSchema = z.object({
    name: z.string().min(2).max(100),
    zoneGeo: z.string().min(10),
    multiplier: z.number().min(1.0).max(5.0),
    isActive: z.boolean().default(true),
  });

  fastify.post('/zones', guard, async (request, reply) => {
    const parsed = zoneCreateSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    const zone = await prisma.surgeZone.create({ data: parsed.data });
    return reply.status(201).send({ zone });
  });

  // PATCH /dispatch/zones/:id — update a surge zone
  const zoneUpdateSchema = z.object({
    name: z.string().min(2).max(100).optional(),
    zoneGeo: z.string().min(10).optional(),
    multiplier: z.number().min(1.0).max(5.0).optional(),
    isActive: z.boolean().optional(),
  });

  fastify.patch('/zones/:id', guard, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = zoneUpdateSchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    const existing = await prisma.surgeZone.findUnique({ where: { id } });
    if (!existing) return reply.status(404).send({ error: 'ZONE_NOT_FOUND' });
    const zone = await prisma.surgeZone.update({ where: { id }, data: parsed.data });
    return reply.send({ zone });
  });

  // GET /dispatch/trips/:tripId — trip detail for the operations console
  fastify.get('/trips/:tripId', guard, async (request, reply) => {
    const { tripId } = request.params as { tripId: string };
    const trip = await prisma.trip.findUnique({
      where: { id: tripId },
      include: {
        rider: { select: { id: true, fullName: true, phone: true } },
        driver: { include: { user: { select: { id: true, fullName: true, phone: true } } } },
      },
    });
    if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });
    return reply.send({ trip });
  });

  // POST /dispatch/trips/:tripId/assign — assign a driver (by userId OR driverProfileId)
  // Unifies admin (profile.id) and dispatcher (userId) console semantics (D05/S09).
  fastify.post('/trips/:tripId/assign', guard, async (request, reply) => {
    const { tripId } = request.params as { tripId: string };
    const { driverId } = (request.body ?? {}) as { driverId?: string };
    if (!driverId) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'driverId required' });
    }
    const dispatcherId = (request as { user: { userId: string } }).user.userId;
    const trip = await prisma.trip.findUnique({ where: { id: tripId } });
    if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });

    // Resolve either a driverProfile.id or a driver's userId to the profile.
    const driver =
      (await prisma.driverProfile.findUnique({ where: { id: driverId } })) ??
      (await prisma.driverProfile.findUnique({ where: { userId: driverId } }));
    if (!driver || driver.status !== 'ONLINE') {
      return reply.status(422).send({ error: 'DRIVER_UNAVAILABLE', message: 'Driver not found or offline' });
    }
    const [suspension, busyTrip] = await Promise.all([
      prisma.driverSuspension.findFirst({ where: { driverId: driver.id, liftedAt: null }, select: { id: true } }),
      prisma.trip.findFirst({
        where: { driverId: driver.id, status: { in: ['MATCHED', 'DRIVER_ARRIVING', 'ARRIVED', 'IN_PROGRESS'] as any } },
        select: { id: true },
      }),
    ]);
    if (suspension) {
      return reply.status(422).send({ error: 'DRIVER_SUSPENDED', message: 'Driver is suspended' });
    }
    if (busyTrip) {
      return reply.status(409).send({ error: 'DRIVER_BUSY', message: 'Driver already has an active trip' });
    }

    if (trip.status === 'REQUESTED') {
      const matching = await transitionTrip({
        prisma,
        tripId,
        from: ['REQUESTED'],
        to: 'MATCHING',
        actorRole: 'DISPATCHER',
        actorId: dispatcherId,
        reason: 'DISPATCH_MATCHING_STARTED',
      });
      if (!matching.ok) return reply.status(409).send({ error: 'CANNOT_ASSIGN', message: 'Trip state changed concurrently' });
      emitTripStatus(tripId, 'MATCHING', undefined, 'DISPATCHER');
    } else if (trip.status !== 'MATCHING') {
      return reply.status(409).send({ error: 'CANNOT_ASSIGN', message: `Trip is ${trip.status}; terminal rides need a new request` });
    }

    const transition = await claimTripDriver({
      prisma,
      redis,
      tripId,
      driverProfileId: driver.id,
      actorRole: 'DISPATCHER',
      actorId: dispatcherId,
      reason: 'DISPATCH_ASSIGN',
    });
    if (!transition.ok) {
      return reply.status(409).send({
        error: transition.reason === 'DRIVER_BUSY' ? 'DRIVER_BUSY' : 'CANNOT_ASSIGN',
        message: transition.reason === 'DRIVER_BUSY' ? 'Driver has another active trip or is no longer online' : `Trip is ${trip.status}`,
      });
    }

    void removeDemand(redis, tripId);
    emitDriverStatus(driver.userId, 'ON_TRIP');
    await prisma.auditLog.create({
      data: {
        adminId: dispatcherId,
        action: 'DISPATCH_ASSIGN',
        resource: 'Trip',
        resourceId: tripId,
        changes: { driverProfileId: driver.id, previousStatus: trip.status },
      },
    });
    emitTripStatus(tripId, 'MATCHED', undefined, 'DISPATCHER');
    emitMatchFound(tripId, trip.riderId, driver.userId);
    void notifyUser(prisma, trip.riderId, {
      type: 'RIDE_MATCHED',
      title: 'Driver assigned',
      body: 'A dispatcher has assigned a driver to your trip.',
      data: { tripId, driverProfileId: driver.id, source: 'DISPATCHER' },
    });
    void notifyUser(prisma, driver.userId, {
      type: 'TRIP_ASSIGNED',
      title: 'Dispatch assignment',
      body: `You have been manually assigned a trip. Pickup: ${trip.pickupAddress}`,
      data: { tripId, source: 'DISPATCHER' },
    });
    return reply.send({ trip: transition.trip });
  });

  // POST /dispatch/trips/:tripId/cancel — dispatcher override cancel.
  // Guarded to active statuses only (audit 2026-09-16 D8): previously a
  // COMPLETED or already-cancelled trip could be silently flipped, which
  // rewrote history and confused the rider's summary/history screens.
  fastify.post('/trips/:tripId/cancel', guard, async (request, reply) => {
    const { tripId } = request.params as { tripId: string };
    const dispatcherId = (request as { user: { userId: string } }).user.userId;
    const trip = await prisma.trip.findUnique({ where: { id: tripId } });
    if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });

    const transition = await transitionTrip({
      prisma,
      tripId,
      from: [...ACTIVE_TRIP_STATUSES],
      to: 'CANCELLED_BY_SYSTEM',
      data: { cancelledAt: new Date(), cancelReason: 'Dispatcher override' },
      actorRole: 'DISPATCHER',
      actorId: dispatcherId,
      reason: 'DISPATCHER_OVERRIDE_CANCEL',
    });
    if (!transition.ok) {
      return reply.status(409).send({ error: 'CANNOT_CANCEL', message: `Trip is ${trip.status}, cannot cancel` });
    }

    void removeDemand(redis, tripId);
    emitTripStatus(tripId, 'CANCELLED_BY_SYSTEM', { cancelReason: 'Dispatcher override' }, 'DISPATCHER');
    if (trip.driverId) {
      const released = await releaseDriverIfIdle({ prisma, redis, driverProfileId: trip.driverId, finishedTripId: tripId });
      if (released) {
        const driver = await prisma.driverProfile.findUnique({ where: { id: trip.driverId }, select: { userId: true } });
        if (driver) emitDriverStatus(driver.userId, 'ONLINE');
      }
    }
    await prisma.auditLog.create({
      data: {
        adminId: dispatcherId,
        action: 'DISPATCH_CANCEL',
        resource: 'Trip',
        resourceId: tripId,
        changes: { previousStatus: trip.status, cancelReason: 'Dispatcher override' },
      },
    });

    if (trip.driverId) {
      const driver = await prisma.driverProfile.findUnique({
        where: { id: trip.driverId },
        select: { userId: true },
      });
      if (driver) {
        void notifyUser(prisma, driver.userId, {
          type: 'TRIP_CANCELLED',
          title: 'Trip cancelled',
          body: 'Dispatch cancelled this trip.',
          data: { tripId, reason: 'DISPATCHER_OVERRIDE_CANCEL' },
        });
      }
    }
    void notifyUser(prisma, trip.riderId, {
      type: 'TRIP_CANCELLED',
      title: 'Trip cancelled',
      body: 'Dispatch cancelled your trip.',
      data: { tripId, reason: 'DISPATCHER_OVERRIDE_CANCEL' },
    });

    return reply.send({ trip: transition.trip });
  });
};
