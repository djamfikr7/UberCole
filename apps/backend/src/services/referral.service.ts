/**
 * UberCole Referral Service
 *
 * Referral code generation + application. Flow:
 *   1. Each user gets a unique referral code (generated lazily on first request or signup).
 *   2. New user provides a referral code during registration → referrer gets a reward promo.
 *   3. New user gets a first-ride-free (FREE_RIDE) promo automatically.
 *
 * Reward amounts (V1 defaults, configurable via env):
 *   REFERRED_USER_REWARD: $3 off first ride (FREE_RIDE capped at $3)
 *   REFERRER_REWARD: $5 off next ride (FIXED discount)
 */

import type { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger.js';
import { randomBytes } from 'crypto';

const REFERRED_USER_REWARD = parseFloat(process.env.REFERRED_USER_REWARD ?? '3');
const REFERRER_REWARD = parseFloat(process.env.REFERRER_REWARD ?? '5');

/**
 * Generate a short, URL-friendly referral code (8 chars, uppercase).
 */
function generateReferralCode(): string {
  return randomBytes(6).toString('base64url').toUpperCase().slice(0, 8);
}

/**
 * Ensure a user has a referral code. Generates one if missing.
 */
export async function ensureReferralCode(prisma: PrismaClient, userId: string): Promise<string> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { referralCode: true } });
  if (user?.referralCode) return user.referralCode;

  // Generate + assign (retry on collision, though extremely unlikely)
  for (let attempt = 0; attempt < 3; attempt++) {
    const code = generateReferralCode();
    try {
      await prisma.user.update({ where: { id: userId }, data: { referralCode: code } });
      return code;
    } catch {
      // Unique constraint collision, retry
      logger.warn({ userId, attempt }, 'Referral code collision, retrying');
    }
  }
  // Fallback: use a longer code
  const code = randomBytes(12).toString('base64url').toUpperCase().slice(0, 16);
  await prisma.user.update({ where: { id: userId }, data: { referralCode: code } });
  return code;
}

/**
 * Apply a referral code during registration.
 * - Validates the referrer exists and is active
 * - Records the referral on the new user's rider profile
 * - Creates a FREE_RIDE promo for the new user (first-ride-free)
 * - Creates a FIXED discount promo for the referrer
 */
export async function applyReferral(
  prisma: PrismaClient,
  newUser: { id: string; fullName: string },
  referralCode: string,
): Promise<{ success: boolean; error?: string }> {
  // Look up referrer
  const referrer = await prisma.user.findUnique({
    where: { referralCode },
    select: { id: true, fullName: true, status: true },
  });

  if (!referrer) {
    return { success: false, error: 'INVALID_REFERRAL_CODE' };
  }
  if (referrer.status !== 'ACTIVE') {
    return { success: false, error: 'REFERRER_INACTIVE' };
  }
  if (referrer.id === newUser.id) {
    return { success: false, error: 'SELF_REFERRAL' };
  }

  // Record on rider profile
  await prisma.riderProfile.updateMany({
    where: { userId: newUser.id },
    data: { referredBy: referrer.id },
  });

  // Create first-ride-free promo for the new user
  const newUserPromo = await prisma.promotion.create({
    data: {
      code: `WELCOME-${newUser.id.slice(0, 6).toUpperCase()}`,
      type: 'FREE_RIDE',
      value: REFERRED_USER_REWARD,
      maxDiscount: REFERRED_USER_REWARD,
      maxUses: 1,
      perUserLimit: 1,
      isActive: true,
      validFrom: new Date(),
      validTo: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
    },
  });
  // Auto-lock for this user
  await prisma.usedPromotion.create({
    data: { promotionId: newUserPromo.id, userId: newUser.id, discountApplied: 0 },
  });

  // Create reward promo for the referrer
  const referrerPromo = await prisma.promotion.create({
    data: {
      code: `REF-${referrer.id.slice(0, 6).toUpperCase()}-${Date.now().toString(36).slice(-4)}`,
      type: 'FIXED',
      value: REFERRER_REWARD,
      maxDiscount: REFERRER_REWARD,
      maxUses: 1,
      perUserLimit: 1,
      isActive: true,
      validFrom: new Date(),
      validTo: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000), // 60 days
    },
  });
  await prisma.usedPromotion.create({
    data: { promotionId: referrerPromo.id, userId: referrer.id, discountApplied: 0 },
  });

  logger.info({ newUser: newUser.id, referrer: referrer.id }, 'Referral applied');
  return { success: true };
}
