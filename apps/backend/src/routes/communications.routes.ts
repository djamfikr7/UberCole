/**
 * communications.routes.ts — chat assistance, voice calls, recordings, SOS
 *
 * In-trip communication layer on top of the existing Messaging module:
 *  - CallSession lifecycle (RINGING → ACTIVE → ENDED | MISSED | REJECTED),
 *    per-trip, with optional voice recording (multipart → local dev store;
 *    S3/MinIO adapter in V1).
 *  - Chat assist: rule-based AI layer producing trip-context summaries,
 *    conflict detection and suggested replies (AR/EN/FR) to steer users to
 *    text over voice for conflict resolution; LLMAdapter interface for a
 *    future real model.
 *  - SOS events with dispatcher/admin acknowledgement.
 *
 * Endpoints (all under /api/v1):
 *  POST /calls                        initiate (tripId, calleeId)
 *  POST /calls/:id/answer             callee answers
 *  POST /calls/:id/end                either party ends
 *  POST /calls/:id/recording          multipart audio upload (driver/rider)
 *  GET  /calls/history                my calls (paginated, with trip context)
 *  POST /chat/assist                  {tripId} → summary + flags + suggestions
 *  POST /sos                          create SOS (lat/lng, type, tripId?, note?)
 *  GET  /sos/me                       my SOS history
 *  GET  /admin/sos                    open SOS events
 *  POST /admin/sos/:id/acknowledge    dispatcher/admin acknowledges (CAS OPEN→ACKNOWLEDGED)
 *  POST /admin/sos/:id/resolve        dispatcher/admin resolves (CAS ACKNOWLEDGED→RESOLVED)
 */

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { emitDispatchAlertToOps } from '../realtime/socket.handlers.js';

// Resolved from the working directory so it works both under tsx (ESM dev)
// and in the compiled CommonJS build. The backend runs from apps/backend.
const RECORDINGS_DIR = join(process.cwd(), 'uploads', 'recordings');

const initiateCallSchema = z.object({
  tripId: z.string().min(1),
  calleeId: z.string().min(1), // userId of the other party
});

const sosSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  type: z.enum(['SOS', 'MEDICAL', 'ACCIDENT', 'HARASSMENT']).default('SOS'),
  tripId: z.string().optional(),
  note: z.string().max(500).optional(),
});

const assistSchema = z.object({
  tripId: z.string().min(1),
  messages: z.array(z.object({ role: z.enum(['rider', 'driver']), text: z.string().max(1000) })).max(50),
});

// ─── Rule-based AI chat assistance ──────────────────────────
// Deterministic MVP of the LLMAdapter: conflict keywords, trip context
// summarization and per-locale canned suggestions. Swap `analyze()` for a
// real model later without changing the route contract.
const CONFLICT_KEYWORDS = [
  'cancel', 'refund', 'money', 'cash', 'pay', 'wait', 'late', 'no', 'refuse',
  'problem', 'wrong', 'حذف', 'استرجاع', 'فلوس', 'مال', 'نقدا', 'انتظر', 'متأخر',
  'لا', 'مشكلة', 'annuler', 'rembours', 'argent', 'espèces', 'attendre', 'retard', 'non', 'problème',
];

const SUGGESTIONS: Record<string, string[]> = {
  en: [
    'I am at the pickup point, please let me know when you arrive.',
    'Could you confirm the fare amount before we start?',
    'I will wait at the pickup location.',
  ],
  ar: [
    'أنا في نقطة الانطلاق، من فضلك أخبرني عند وصولك.',
    'هل يمكنك تأكيد قيمة الأجرة قبل الانطلاق؟',
    'سأنتظر في مكان الانطلاق.',
  ],
  fr: [
    'Je suis au point de départ, merci de me prévenir à votre arrivée.',
    'Pouvez-vous confirmer le montant de la course avant de partir ?',
    'Je vous attends au point de départ.',
  ],
};

function detectConflicts(messages: Array<{ role: string; text: string }>): string[] {
  const text = messages.map((m) => m.text.toLowerCase()).join(' ');
  const found = CONFLICT_KEYWORDS.filter((k) => text.includes(k.toLowerCase()));
  return found.length > 0 ? [...new Set(found)].slice(0, 6) : [];
}

export const communicationsRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma, authenticate, authorize } = fastify as unknown as {
    prisma: import('@prisma/client').PrismaClient;
    authenticate: (req: unknown) => void;
    authorize: (roles: string[]) => (req: unknown) => void;
  };

  // POST /calls — initiate a call within an active trip
  fastify.post('/calls', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const parseResult = initiateCallSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }
    const { tripId, calleeId } = parseResult.data;
    if (calleeId === userId) {
      return reply.status(422).send({ error: 'SELF_CALL', message: 'Cannot call yourself' });
    }
    const trip = await prisma.trip.findUnique({ where: { id: tripId }, select: { riderId: true, driverId: true } });
    if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });
    const driverUserId = trip.driverId
      ? (await prisma.driverProfile.findUnique({ where: { id: trip.driverId }, select: { userId: true } }))?.userId
      : null;
    if (!(trip.riderId === userId || driverUserId === userId)) {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only trip participants can call' });
    }

    // One active call per trip
    const activeCall = await prisma.callSession.findFirst({
      where: { tripId, status: { in: ['RINGING', 'ACTIVE'] } },
    });
    if (activeCall) {
      return reply.status(409).send({ error: 'ACTIVE_CALL_EXISTS', message: 'A call is already active on this trip' });
    }

    const call = await prisma.callSession.create({
      data: { tripId, callerId: userId, calleeId, status: 'RINGING' },
    });
    return reply.status(201).send({ call });
  });

  // POST /calls/:id/answer — callee answers
  fastify.post('/calls/:id/answer', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const { id } = request.params as { id: string };
    const call = await prisma.callSession.findUnique({ where: { id } });
    if (!call) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Call not found' });
    if (call.calleeId !== userId) {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Not your call' });
    }
    if (call.status !== 'RINGING') {
      return reply.status(409).send({ error: 'INVALID_STATE', message: `Call is ${call.status}` });
    }
    const updated = await prisma.callSession.update({ where: { id }, data: { status: 'ACTIVE' } });
    return reply.send({ call: updated });
  });

  // POST /calls/:id/end — either party ends (records duration)
  fastify.post('/calls/:id/end', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const { id } = request.params as { id: string };
    const call = await prisma.callSession.findUnique({ where: { id } });
    if (!call) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Call not found' });
    if (call.callerId !== userId && call.calleeId !== userId) {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Not your call' });
    }
    if (['ENDED', 'MISSED', 'REJECTED'].includes(call.status)) {
      return reply.send({ call });
    }
    const durationSec = Math.max(0, Math.round((Date.now() - call.startedAt.getTime()) / 1000));
    const updated = await prisma.callSession.update({
      where: { id },
      data: { status: durationSec === 0 ? 'MISSED' : 'ENDED', endedAt: new Date(), durationSec },
    });
    return reply.send({ call: updated });
  });

  // POST /calls/:id/recording — multipart voice recording (local disk: RECORDINGS_DIR; MinIO/S3 migration tracked as V2 — see wiki/Roadmap.md)
  fastify.post('/calls/:id/recording', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const { id } = request.params as { id: string };
    const call = await prisma.callSession.findUnique({ where: { id } });
    if (!call) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Call not found' });
    if (call.callerId !== userId && call.calleeId !== userId) {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Not your call' });
    }

    const data = await request.file();
    if (!data) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', message: 'audio file required (field: audio)' });
    }
    mkdirSync(RECORDINGS_DIR, { recursive: true });
    const filename = `${call.id}-${randomUUID()}.webm`;
    const filePath = join(RECORDINGS_DIR, filename);
    const chunks: Buffer[] = [];
    for await (const chunk of data.file) chunks.push(chunk as Buffer);
    writeFileSync(filePath, Buffer.concat(chunks));

    const updated = await prisma.callSession.update({
      where: { id },
      data: { recordingPath: filename },
    });
    return reply.status(201).send({ call: updated, recording: filename });
  });

  // GET /calls/history — my calls with trip context
  fastify.get('/calls/history', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const calls = await prisma.callSession.findMany({
      where: { OR: [{ callerId: userId }, { calleeId: userId }] },
      orderBy: { startedAt: 'desc' },
      take: 30,
    });
    // CallSession.tripId is a loose reference (no FK) — fetch trip context separately
    const tripIds = [...new Set(calls.map((c) => c.tripId).filter((x): x is string => x != null))];
    const trips = tripIds.length > 0
      ? await prisma.trip.findMany({
          where: { id: { in: tripIds } },
          select: { id: true, pickupAddress: true, destinationAddress: true, status: true },
        })
      : [];
    const tripMap = new Map(trips.map((t) => [t.id, t]));
    return reply.send({
      calls: calls.map((c) => ({
        id: c.id,
        tripId: c.tripId,
        status: c.status,
        startedAt: c.startedAt,
        endedAt: c.endedAt,
        durationSec: c.durationSec,
        hasRecording: c.recordingPath != null,
        direction: c.callerId === userId ? 'OUTGOING' : 'INCOMING',
        trip: c.tripId ? (tripMap.get(c.tripId) ?? null) : null,
      })),
    });
  });

  // POST /chat/assist — AI assistance: summary, conflict flags, suggestions
  fastify.post('/chat/assist', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const parseResult = assistSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }
    const { tripId, messages } = parseResult.data;

    const trip = await prisma.trip.findUnique({
      where: { id: tripId },
      select: { id: true, status: true, pickupAddress: true, destinationAddress: true, fareEstimate: true, riderId: true },
    });
    if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });

    const conflicts = detectConflicts(messages);
    const lastExchange = messages.slice(-4).map((m) => ({ role: m.role, text: m.text }));

    // Deterministic "AI" output — summary + steering to text for conflicts
    return reply.send({
      tripId,
      summary: {
        status: trip.status,
        route: `${trip.pickupAddress} → ${trip.destinationAddress}`,
        fareEstimate: Number(trip.fareEstimate),
        messageCount: messages.length,
        lastExchange,
      },
      conflictDetected: conflicts.length > 0,
      conflictKeywords: conflicts,
      // Steer users to text (auditable) instead of voice for disputes
      guidance: conflicts.length > 0
        ? 'CONFLICT_RESOLUTION'
        : 'COURTESY',
      suggestions: SUGGESTIONS,
      escalation: conflicts.length > 0
        ? { recommended: 'SUPPORT_TICKET', message: 'Open a support ticket to keep an auditable record; call support for urgent matters.' }
        : null,
      // LLM adapter point (V1): swap this deterministic analysis for a model
      engine: 'rule-based-v1',
    });
  });

  // POST /sos — create an SOS event
  fastify.post('/sos', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const parseResult = sosSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }
    const data = parseResult.data;
    // Prevent duplicate OPEN SOS for the same user/trip (F10).
    const existingOpen = await prisma.sOSEvent.findFirst({
      where: {
        status: 'OPEN',
        userId,
        ...(data.tripId !== undefined ? { tripId: data.tripId } : { tripId: null }),
      },
      select: { id: true },
    });
    if (existingOpen) {
      return reply.status(409).send({
        error: 'SOS_ALREADY_OPEN',
        message: 'An open SOS event already exists for this user and trip',
        sosId: existingOpen.id,
      });
    }
    let sos;
    try {
      sos = await prisma.sOSEvent.create({
        data: {
          userId,
          lat: data.lat,
          lng: data.lng,
          type: data.type,
          status: 'OPEN',
          ...(data.tripId !== undefined ? { tripId: data.tripId } : {}),
          ...(data.note !== undefined ? { note: data.note } : {}),
        },
      });
    } catch (err) {
      // The partial unique index is the concurrency authority for duplicate
      // OPEN SOS events; the earlier read only provides a fast friendly path.
      if ((err as { code?: string })?.code === 'P2002') {
        const duplicate = await prisma.sOSEvent.findFirst({
          where: {
            status: 'OPEN',
            userId,
            ...(data.tripId !== undefined ? { tripId: data.tripId } : { tripId: null }),
          },
          select: { id: true },
        });
        if (duplicate) {
          return reply.status(409).send({
            error: 'SOS_ALREADY_OPEN',
            message: 'An open SOS event already exists for this user and trip',
            sosId: duplicate.id,
          });
        }
      }
      throw err;
    }
    emitDispatchAlertToOps({
      id: `sos-${sos.id}`,
      type: 'SOS',
      severity: 'critical',
      title: `🚨 ${data.type} alert`,
      message: `Emergency at ${data.lat.toFixed(5)}, ${data.lng.toFixed(5)}${data.tripId ? ` (trip ${data.tripId})` : ''}`,
      tripId: data.tripId,
      sosId: sos.id,
      acknowledged: false,
      createdAt: sos.createdAt.toISOString(),
    });
    return reply.status(201).send({ sos });
  });

  // GET /sos/me — my SOS history
  fastify.get('/sos/me', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const events = await prisma.sOSEvent.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return reply.send({ events });
  });

  // GET /admin/sos — open events for dispatcher/admin
  fastify.get('/admin/sos', { preHandler: [authorize(['ADMIN', 'DISPATCHER'])] }, async (_request, reply) => {
    const events = await prisma.sOSEvent.findMany({
      where: { status: { in: ['OPEN', 'ACKNOWLEDGED'] } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return reply.send({ events });
  });

  // POST /admin/sos/:id/acknowledge — CAS OPEN → ACKNOWLEDGED
  fastify.post('/admin/sos/:id/acknowledge', { preHandler: [authorize(['ADMIN', 'DISPATCHER'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { userId } = request.user as { userId: string };
    const claimed = await prisma.sOSEvent.updateMany({
      where: { id, status: 'OPEN' },
      data: { status: 'ACKNOWLEDGED', acknowledgedBy: userId },
    });
    if (claimed.count === 0) {
      const existing = await prisma.sOSEvent.findUnique({ where: { id }, select: { status: true } });
      if (!existing) return reply.status(404).send({ error: 'NOT_FOUND', message: 'SOS not found' });
      return reply.status(409).send({ error: 'INVALID_STATE', message: `SOS is ${existing.status}, not OPEN` });
    }
    const updated = await prisma.sOSEvent.findUnique({ where: { id } });
    return reply.send({ sos: updated });
  });

  // POST /admin/sos/:id/resolve — CAS ACKNOWLEDGED → RESOLVED
  fastify.post('/admin/sos/:id/resolve', { preHandler: [authorize(['ADMIN', 'DISPATCHER'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const claimed = await prisma.sOSEvent.updateMany({
      where: { id, status: 'ACKNOWLEDGED' },
      data: { status: 'RESOLVED' },
    });
    if (claimed.count === 0) {
      const existing = await prisma.sOSEvent.findUnique({ where: { id }, select: { status: true } });
      if (!existing) return reply.status(404).send({ error: 'NOT_FOUND', message: 'SOS not found' });
      return reply.status(409).send({ error: 'INVALID_STATE', message: `SOS is ${existing.status}, not ACKNOWLEDGED` });
    }
    const updated = await prisma.sOSEvent.findUnique({ where: { id } });
    return reply.send({ sos: updated });
  });
};
