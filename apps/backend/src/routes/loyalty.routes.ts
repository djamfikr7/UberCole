/**
 * loyalty.routes.ts — tiered privileges for riders and drivers (P04)
 *
 * Tiers are computed from usage patterns (rating, trips in 30 days, spend in
 * 30 days) against admin-configurable LoyaltyTier rows. Benefits:
 *  - RIDER: booking-fee reduction %, wallet cashback % on fares, max trip
 *    distance access, heatmap access.
 *  - DRIVER: payout bonus % on the 75% base split, heatmap access.
 *
 * Endpoints:
 *  GET /loyalty/me                 my computed tier + benefits
 *  GET /admin/loyalty/tiers        all tier configs
 *  POST /admin/loyalty/tiers       upsert a tier config
 *  GET /maps/heatmap               last-24h trip density (tier/ADMIN gated)
 */

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';

const tierSchema = z.object({
  role: z.enum(['RIDER', 'DRIVER']),
  tier: z.enum(['BRONZE', 'SILVER', 'GOLD', 'PLATINUM']),
  minRating: z.number().min(0).max(5).default(0),
  minTrips30d: z.number().int().min(0).default(0),
  minSpend30d: z.number().min(0).default(0),
  feeReductionPct: z.number().min(0).max(50).default(0),
  maxTripDistanceKm: z.number().int().min(10).max(500).default(200),
  heatmapAccess: z.boolean().default(false),
  rewardPct: z.number().min(0).max(20).default(0),
});

/** Default tier ladder when no config exists yet (Algeria market defaults). */
const DEFAULT_TIERS = [
  { role: 'RIDER', tier: 'BRONZE', minRating: 0, minTrips30d: 0, minSpend30d: 0, feeReductionPct: 0, maxTripDistanceKm: 30, heatmapAccess: false, rewardPct: 0 },
  { role: 'RIDER', tier: 'SILVER', minRating: 4.2, minTrips30d: 5, minSpend30d: 3000, feeReductionPct: 5, maxTripDistanceKm: 60, heatmapAccess: false, rewardPct: 1 },
  { role: 'RIDER', tier: 'GOLD', minRating: 4.4, minTrips30d: 15, minSpend30d: 10000, feeReductionPct: 10, maxTripDistanceKm: 150, heatmapAccess: true, rewardPct: 2 },
  { role: 'RIDER', tier: 'PLATINUM', minRating: 4.6, minTrips30d: 30, minSpend30d: 25000, feeReductionPct: 15, maxTripDistanceKm: 500, heatmapAccess: true, rewardPct: 3 },
  { role: 'DRIVER', tier: 'BRONZE', minRating: 0, minTrips30d: 0, minSpend30d: 0, feeReductionPct: 0, maxTripDistanceKm: 200, heatmapAccess: false, rewardPct: 0 },
  { role: 'DRIVER', tier: 'SILVER', minRating: 4.3, minTrips30d: 20, minSpend30d: 0, feeReductionPct: 3, maxTripDistanceKm: 200, heatmapAccess: false, rewardPct: 0 },
  { role: 'DRIVER', tier: 'GOLD', minRating: 4.5, minTrips30d: 60, minSpend30d: 0, feeReductionPct: 5, maxTripDistanceKm: 200, heatmapAccess: true, rewardPct: 0 },
  { role: 'DRIVER', tier: 'PLATINUM', minRating: 4.7, minTrips30d: 120, minSpend30d: 0, feeReductionPct: 8, maxTripDistanceKm: 200, heatmapAccess: true, rewardPct: 0 },
] as const;

/** Compute the best qualifying tier for a user's stats. */
export async function computeUserTier(
  prisma: import('@prisma/client').PrismaClient,
  userId: string,
  role: 'RIDER' | 'DRIVER',
): Promise<{ tier: string; benefits: Record<string, unknown>; stats: Record<string, number> }> {
  const now = new Date();
  const since30d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  let configs = await prisma.loyaltyTier.findMany({ where: { role, isActive: true } });
  if (configs.length === 0) {
    // Seed defaults on first use (idempotent, no migration needed)
    for (const t of DEFAULT_TIERS.filter((t) => t.role === role)) {
      await prisma.loyaltyTier.upsert({
        where: { role_tier: { role: t.role, tier: t.tier } },
        update: {},
        create: { ...t },
      });
    }
    configs = await prisma.loyaltyTier.findMany({ where: { role, isActive: true } });
  }

  let stats: Record<string, number> = { ratingAvg: 0, trips30d: 0, spend30d: 0 };
  if (role === 'RIDER') {
    const [ratingAgg, trips30d, spendAgg] = await Promise.all([
      prisma.riderProfile.aggregate({ where: { userId }, _avg: { ratingAvg: true } }),
      prisma.trip.count({ where: { riderId: userId, status: 'COMPLETED', completedAt: { gte: since30d } } }),
      prisma.trip.aggregate({
        where: { riderId: userId, status: 'COMPLETED', completedAt: { gte: since30d } },
        _sum: { fareFinal: true },
      }),
    ]);
    stats = {
      ratingAvg: ratingAgg._avg.ratingAvg ?? 5,
      trips30d: trips30d,
      spend30d: Number(spendAgg._sum.fareFinal ?? 0),
    };
  } else {
    const profile = await prisma.driverProfile.findUnique({
      where: { userId },
      select: { ratingAvg: true, totalTrips: true },
    });
    const trips30d = await prisma.trip.count({
      where: { driver: { userId }, status: 'COMPLETED', completedAt: { gte: since30d } },
    });
    stats = { ratingAvg: profile?.ratingAvg ?? 5, trips30d: trips30d, spend30d: 0 };
  }

  // Highest qualifying tier wins
  const order = ['BRONZE', 'SILVER', 'GOLD', 'PLATINUM'];
  let best = configs.find((c) => c.tier === 'BRONZE') ?? configs[0];
  for (const c of configs) {
    const qualifies =
      stats.ratingAvg >= c.minRating &&
      stats.trips30d >= c.minTrips30d &&
      stats.spend30d >= Number(c.minSpend30d);
    if (qualifies && order.indexOf(c.tier) >= order.indexOf(best.tier)) best = c;
  }

  // Defensive: if the config table is empty (seed failure/race) never crash —
  // fall back to a zero-benefit BRONZE so pricing/payments keep working.
  if (!best) {
    return {
      tier: 'BRONZE',
      benefits: { feeReductionPct: 0, maxTripDistanceKm: 30, heatmapAccess: false, rewardPct: 0 },
      stats,
    };
  }

  return {
    tier: best.tier,
    benefits: {
      feeReductionPct: best.feeReductionPct,
      maxTripDistanceKm: best.maxTripDistanceKm,
      heatmapAccess: best.heatmapAccess,
      rewardPct: best.rewardPct,
    },
    stats,
  };
}

export const loyaltyRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma, authenticate, authorize } = fastify as unknown as {
    prisma: import('@prisma/client').PrismaClient;
    authenticate: (req: unknown) => void;
    authorize: (roles: string[]) => (req: unknown) => void;
  };

  // GET /loyalty/me — my tier + benefits
  fastify.get('/loyalty/me', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId, role } = request.user as { userId: string; role: string };
    const tier = await computeUserTier(prisma, userId, role as 'RIDER' | 'DRIVER');
    return reply.send({ ...tier, role });
  });

  // GET /admin/loyalty/tiers
  fastify.get('/admin/loyalty/tiers', { preHandler: [authorize(['ADMIN'])] }, async (_request, reply) => {
    const tiers = await prisma.loyaltyTier.findMany({ orderBy: [{ role: 'asc' }, { tier: 'asc' }] });
    return reply.send({ tiers });
  });

  // POST /admin/loyalty/tiers — upsert a tier config
  fastify.post('/admin/loyalty/tiers', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const parseResult = tierSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });
    }
    const d = parseResult.data;
    const tier = await prisma.loyaltyTier.upsert({
      where: { role_tier: { role: d.role, tier: d.tier } },
      update: {
        minRating: d.minRating,
        minTrips30d: d.minTrips30d,
        minSpend30d: d.minSpend30d,
        feeReductionPct: d.feeReductionPct,
        maxTripDistanceKm: d.maxTripDistanceKm,
        heatmapAccess: d.heatmapAccess,
        rewardPct: d.rewardPct,
        isActive: true,
      },
      create: { ...d },
    });
    return reply.status(201).send({ tier });
  });

  // GET /maps/heatmap — last-24h completed-trip density (tier-gated)
  fastify.get('/maps/heatmap', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId, role } = request.user as { userId: string; role: string };
    if (role === 'RIDER') {
      const { benefits } = await computeUserTier(prisma, userId, 'RIDER');
      if (!benefits.heatmapAccess) {
        return reply.status(403).send({
          error: 'HEATMAP_REQUIRES_TIER',
          message: 'Heatmap access requires GOLD tier or higher',
        });
      }
    }
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const trips = await prisma.trip.findMany({
      where: { status: 'COMPLETED', completedAt: { gte: since } },
      select: { pickupLat: true, pickupLng: true, destinationLat: true, destinationLng: true },
      take: 2000,
    });
    return reply.send({
      features: trips.map((t) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [t.pickupLng, t.pickupLat] },
      })),
      generatedAt: new Date().toISOString(),
    });
  });
};
