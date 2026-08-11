/**
 * quest.service.ts — G5 Driver Quests / Gamification
 *
 * Active quests (targetTrips within validFrom/validTo) advance on every
 * completed trip; drivers claim the bonus into their wallet exactly once.
 * Fire-and-forget — gamification must never break the trip-completion flow.
 */

import type { PrismaClient } from '@prisma/client';

/**
 * Advance a driver's quest progress after a completed trip.
 * Called fire-and-forget from the trip-complete endpoint.
 */
export async function advanceQuestProgress(
  prisma: PrismaClient,
  driverProfileId: string,
): Promise<void> {
  try {
    const now = new Date();
    const quests = await prisma.driverQuest.findMany({
      where: { isActive: true, validFrom: { lte: now }, validTo: { gte: now } },
      select: { id: true, targetTrips: true },
    });
    if (quests.length === 0) return;

    for (const quest of quests) {
      const progress = await prisma.driverQuestProgress.upsert({
        where: { questId_driverId: { questId: quest.id, driverId: driverProfileId } },
        update: {},
        create: { questId: quest.id, driverId: driverProfileId },
      });
      if (progress.bonusPaid || progress.isCompleted) continue;
      const completedTrips = progress.completedTrips + 1;
      await prisma.driverQuestProgress.update({
        where: { id: progress.id },
        data: {
          completedTrips,
          isCompleted: completedTrips >= quest.targetTrips,
        },
      });
    }
  } catch (err) {
    // Gamification must never break trip completion
    // eslint-disable-next-line no-console
    console.warn('quests: progress advance failed', err);
  }
}

export interface QuestClaimResult {
  claimed: boolean;
  reason?: string;
  bonusAmount?: number;
}

/**
 * Claim a completed quest's bonus into the driver's wallet (once).
 * Atomic: the claim is guarded by a conditional update on bonusPaid.
 */
export async function claimQuestBonus(
  prisma: PrismaClient,
  driverProfileId: string,
  questId: string,
  userId: string,
): Promise<QuestClaimResult> {
  const progress = await prisma.driverQuestProgress.findUnique({
    where: { questId_driverId: { questId, driverId: driverProfileId } },
    include: { quest: true },
  });
  if (!progress) return { claimed: false, reason: 'NOT_ENROLLED' };
  if (!progress.isCompleted) return { claimed: false, reason: 'NOT_COMPLETED' };

  // Atomic: the bonusPaid claim guard and the wallet credit share one
  // transaction — a failed credit never silently loses the claim.
  const { creditWalletTx } = await import('./settlement.service.js');
  const bonus = Number(progress.quest.bonusAmount);
  let claimed = false;
  await prisma.$transaction(async (tx) => {
    const guard = await tx.driverQuestProgress.updateMany({
      where: { id: progress.id, isCompleted: true, bonusPaid: false },
      data: { bonusPaid: true, bonusPaidAt: new Date() },
    });
    if (guard.count === 0) return; // another claim won the race
    await creditWalletTx(
      tx,
      userId,
      bonus,
      'QUEST_BONUS',
      `Quest bonus: ${progress.quest.title}`,
      questId,
    );
    claimed = true;
  });

  return claimed ? { claimed: true, bonusAmount: bonus } : { claimed: false, reason: 'ALREADY_CLAIMED' };
}
