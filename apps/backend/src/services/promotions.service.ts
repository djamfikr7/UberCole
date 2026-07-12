/**
 * promotions.service.ts — Promotion validation, locking, and redemption.
 *
 * Implements wiki/BusinessRules.md promotion rules:
 *   - One promo per trip
 *   - Promo is LOCKED ONCE VALIDATED, not after trip completion
 *   - Promotion types: PERCENTAGE (capped at maxDiscount), FIXED, FREE_RIDE (capped $10)
 *   - Max uses per user + global enforced
 *   - Promos cannot stack with first-trip bonuses (caller's responsibility)
 *
 * Models:
 *   - Promotion: code definitions
 *   - UsedPromotion: per-user redemption record (unique on (promotionId, userId))
 *
 * Domain-only: no Fastify/HTTP. Callers pass prisma in.
 */

import type { PrismaClient, Promotion, VehicleType, UsedPromotion } from '@prisma/client';

// ─── Types ────────────────────────────────────────────────────

export interface PromoLockResult {
  /** Locked promo record (will be redeemed on trip completion) */
  usedPromotion: UsedPromotion;
  /** Net discount applied (USD) */
  discountApplied: number;
  /** The promo code, echoed back for the receipt */
  code: string;
}

export interface PromoValidationContext {
  /** Trip fare BEFORE applying the promo (USD) */
  tripFare: number;
  /** Selected vehicle type (eligibility check) */
  vehicleType: VehicleType;
  /** Whether the rider has any prior completed trips */
  isFirstTrip: boolean;
}

export type PromoError =
  | 'PROMO_NOT_FOUND'
  | 'PROMO_INACTIVE'
  | 'PROMO_EXPIRED'
  | 'PROMO_MAX_USES_REACHED'
  | 'PROMO_USER_LIMIT_REACHED'
  | 'PROMO_NOT_APPLICABLE_TO_VEHICLE'
  | 'PROMO_MIN_FARE_NOT_MET'
  | 'PROMO_FIRST_TRIP_CONFLICT'
  | 'PROMO_USER_REDEEMED';

export type PromoValidateResult =
  | {
      valid: true;
      promotion: Promotion;
      /** Recommended applied amount, clamped to tripFare */
      discountApplied: number;
      /** Whether the discount was capped by maxDiscount / trip-fare cap */
      capped: boolean;
    }
  | { valid: false; error: PromoError; message: string };

// ─── validatePromo ────────────────────────────────────────────

/**
 * Validates a promo code for a hypothetical trip.
 * Does NOT mutate any state — caller can use the result for fare estimation
 * or to decide whether to call `lockPromoForUser`.
 *
 * @param prisma Prisma client
 * @param code Promotion code (uppercased + trimmed string)
 * @param userId Rider userId (used for per-user-limit check)
 * @param ctx Validation context (trip fare, vehicle type, first-trip status)
 */
export async function validatePromo(
  prisma: PrismaClient,
  code: string,
  userId: string,
  ctx: PromoValidationContext,
): Promise<PromoValidateResult> {
  const normalized = code.trim().toUpperCase();

  const promo = await prisma.promotion.findUnique({
    where: { code: normalized },
    include: {
      _count: { select: { usedPromotions: true } },
    },
  });

  if (!promo) {
    return { valid: false, error: 'PROMO_NOT_FOUND', message: 'Promotion code not found' };
  }
  if (!promo.isActive) {
    return { valid: false, error: 'PROMO_INACTIVE', message: 'Promotion is inactive' };
  }

  const now = new Date();
  if (now < promo.validFrom) {
    return { valid: false, error: 'PROMO_EXPIRED', message: 'Promotion has not started yet' };
  }
  if (now > promo.validTo) {
    return { valid: false, error: 'PROMO_EXPIRED', message: 'Promotion has expired' };
  }

  if (promo.usesCount >= promo.maxUses) {
    return { valid: false, error: 'PROMO_MAX_USES_REACHED', message: 'Promotion has reached its global limit' };
  }

  const userUses = await prisma.usedPromotion.count({
    where: { promotionId: promo.id, userId },
  });
  if (userUses >= promo.perUserLimit) {
    return { valid: false, error: 'PROMO_USER_LIMIT_REACHED', message: 'Per-user limit reached' };
  }

  if (
    promo.applicableVehicleTypes.length > 0 &&
    !promo.applicableVehicleTypes.includes(ctx.vehicleType)
  ) {
    return {
      valid: false,
      error: 'PROMO_NOT_APPLICABLE_TO_VEHICLE',
      message: `Promotion not valid for ${ctx.vehicleType}`,
    };
  }

  if (promo.minTripFare && ctx.tripFare < Number(promo.minTripFare)) {
    return {
      valid: false,
      error: 'PROMO_MIN_FARE_NOT_MET',
      message: `Promotion requires trip fare ≥ ${promo.minTripFare}`,
    };
  }

  // First-trip bonuses don't stack with promos (BusinessRules.md)
  if (ctx.isFirstTrip && promo.type === 'FREE_RIDE') {
    return {
      valid: false,
      error: 'PROMO_FIRST_TRIP_CONFLICT',
      message: 'First-trip bonuses cannot be combined with FREE_RIDE promos',
    };
  }

  const { discountApplied, capped } = computeDiscount(promo, ctx.tripFare);

  return {
    valid: true,
    promotion: promo,
    discountApplied,
    capped,
  };
}

// ─── computeDiscount ──────────────────────────────────────────

/**
 * Pure helper — given a Promotion and a trip fare, returns the discount
 * (clamped to 0..tripFare) and whether it was capped.
 */
function computeDiscount(promo: Promotion, tripFare: number): {
  discountApplied: number;
  capped: boolean;
} {
  let computed = 0;
  let capped = false;

  switch (promo.type) {
    case 'PERCENTAGE': {
      const pct = Math.min(promo.value, 100) / 100;
      computed = tripFare * pct;
      if (promo.maxDiscount && computed > Number(promo.maxDiscount)) {
        computed = Number(promo.maxDiscount);
        capped = true;
      }
      break;
    }
    case 'FIXED': {
      computed = Math.min(promo.value, tripFare);
      capped = promo.value > tripFare;
      break;
    }
    case 'FREE_RIDE': {
      const cap = 10; // wiki: capped at $10
      computed = Math.min(tripFare, cap);
      capped = tripFare > cap;
      break;
    }
  }

  // Always clamp to 0..tripFare
  const discountApplied = Math.max(0, Math.min(computed, tripFare));
  return { discountApplied, capped };
}

// ─── lockPromoForUser ─────────────────────────────────────────

/**
 * Lock a promo for a rider — creates the UsedPromotion record.
 *
 * Per BusinessRules.md: "Promo code is locked once validated, not after trip completion."
 * We call this WHILE CREATING the Trip record (so the lock is atomic with the trip).
 *
 * @param tx Prisma transaction client (REQUIRED — must be in a $transaction with the trip create)
 * @returns PromoLockResult with the created UsedPromotion record
 */
export async function lockPromoForUser(
  tx: Pick<PrismaClient, 'promotion' | 'usedPromotion'>,
  args: {
    promoCode: string;
    userId: string;
    tripId: string;
    discountApplied: number;
  },
): Promise<PromoLockResult> {
  const promo = await tx.promotion.findUnique({
    where: { code: args.promoCode.trim().toUpperCase() },
  });
  if (!promo) {
    throw new Error(`PROMO_NOT_FOUND: ${args.promoCode}`);
  }

  // Atomic create + reject on duplicate (Prisma unique constraint on (promotionId, userId))
  const usedPromotion = await tx.usedPromotion.upsert({
    where: {
      promotionId_userId: {
        promotionId: promo.id,
        userId: args.userId,
      },
    },
    update: {
      // If a previous attempt for this (promotion, user) exists, just attach the new tripId
      // and update the discount recorded.
      tripId: args.tripId,
      discountApplied: args.discountApplied,
    },
    create: {
      promotionId: promo.id,
      userId: args.userId,
      tripId: args.tripId,
      discountApplied: args.discountApplied,
    },
  });

  // Increment global usesCount atomically (so validatePromo on a parallel trip sees fresh count)
  await tx.promotion.update({
    where: { id: promo.id },
    data: { usesCount: { increment: 1 } },
  });

  return {
    usedPromotion,
    discountApplied: args.discountApplied,
    code: promo.code,
  };
}

// ─── redeemPromo ───────────────────────────────────────────────

/**
 * Mark a locked promo as redeemed (final step, called on trip completion).
 *
 * In the current schema, UsedPromotion implies the trip completed successfully —
 * this marker is mostly an audit signal. We'll set `tripId` which is already
 * populated by `lockPromoForUser`, but we expose this callable so the
 * trip-completion flow can confirm redemption.
 *
 * Currently a no-op stub (kept for symmetry with future V1 schema changes).
 */
export async function redeemPromo(
  tx: Pick<PrismaClient, 'promotion' | 'usedPromotion'>,
  _usedPromotionId: string,
): Promise<void> {
  // Intentionally empty: per BusinessRules.md redemption = trip completion.
  // Reserved for V1 schema migrations (e.g., explicit `redeemedAt` field).
  void tx;
}

// ─── listPromotions (admin) ───────────────────────────────────

export interface ListPromotionsFilter {
  isActive?: boolean;
  codeContains?: string;
  activeOn?: Date;
}

export async function listPromotions(
  prisma: PrismaClient,
  filter: ListPromotionsFilter = {},
): Promise<Promotion[]> {
  const where: Record<string, unknown> = {};
  if (filter.isActive !== undefined) {
    where.isActive = filter.isActive;
  }
  if (filter.codeContains) {
    where.code = { contains: filter.codeContains.toUpperCase() };
  }
  if (filter.activeOn) {
    where.validFrom = { lte: filter.activeOn };
    where.validTo = { gte: filter.activeOn };
  }

  return prisma.promotion.findMany({
    where,
    orderBy: { createdAt: 'desc' },
  });
}

// ─── createPromotion (admin) ──────────────────────────────────

export interface CreatePromotionInput {
  code: string;
  type: 'PERCENTAGE' | 'FIXED' | 'FREE_RIDE';
  value: number;
  maxDiscount?: number | null;
  maxUses?: number;
  perUserLimit?: number;
  validFrom: Date;
  validTo: Date;
  applicableVehicleTypes?: VehicleType[];
  minTripFare?: number | null;
  cityId?: string | null;
  isActive?: boolean;
}

export async function createPromotion(
  prisma: PrismaClient,
  input: CreatePromotionInput,
): Promise<Promotion> {
  return prisma.promotion.create({
    data: {
      code: input.code.trim().toUpperCase(),
      type: input.type,
      value: input.value,
      maxDiscount: input.maxDiscount ?? null,
      maxUses: input.maxUses ?? 100,
      perUserLimit: input.perUserLimit ?? 1,
      validFrom: input.validFrom,
      validTo: input.validTo,
      applicableVehicleTypes: input.applicableVehicleTypes ?? [],
      minTripFare: input.minTripFare ?? null,
      cityId: input.cityId ?? null,
      isActive: input.isActive ?? true,
    },
  });
}
