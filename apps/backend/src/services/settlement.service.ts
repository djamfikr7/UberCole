/**
 * settlement.service.ts — G1 Delivery/Food/Grocery Settlement Engine
 *
 * Closes the money loop that previously ended at the courier's pocket:
 *
 *  MERCHANT ORDER (food/grocery) — rider pays courier cash COD = items + fee:
 *    merchant wallet  += itemsSubtotal × (1 − commissionRate)
 *    courier  wallet  += delivery fare (the 150 DA delivery fee)
 *    platform retains  itemsSubtotal × commissionRate
 *    MerchantOrder.status → DELIVERED
 *
 *  PURE COURIER — rider/sender pays courier fare; if COD, the recipient's
 *    cash is OWED to the sender (recorded; admin pays out later):
 *    courier wallet += fare
 *    Delivery.codOwedToSender = codAmount
 *
 * Idempotent: settlement is guarded by a conditional update on settledAt.
 */

import type { PrismaClient } from '@prisma/client';
import { LedgerAccountKind, LedgerDirection, postWalletMovement } from './ledger.service.js';

const round2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * Pure helper: merchant net payout for a goods subtotal at a commission rate.
 * Mirrors the settlement engine math below (commission then net, both round2):
 *   commission = round2(subtotal × commissionRate)
 *   net = round2(subtotal − commission)
 */
export function computeMerchantNet(subtotal: number, commissionRate: number): number {
  const commission = round2(subtotal * commissionRate);
  return round2(subtotal - commission);
}

/** Credit (or create) a user wallet inside a transaction, returning new balance. */
export async function creditWalletTx(
  tx: any,
  userId: string,
  amount: number,
  type: string,
  description: string,
  reference?: string,
  counterKind: LedgerAccountKind = LedgerAccountKind.CASH_CLEARING,
): Promise<number> {
  let wallet = await tx.wallet.findUnique({ where: { userId } });
  if (!wallet) wallet = await tx.wallet.create({ data: { userId, balance: 0 } });
  // Atomic increment (no read-then-write lost updates under concurrency).
  await tx.wallet.update({ where: { id: wallet.id }, data: { balance: { increment: round2(amount) } } });
  const updated = await tx.wallet.findUniqueOrThrow({ where: { id: wallet.id } });
  const newBalance = round2(Number(updated.balance));
  const walletTx = await tx.walletTransaction.create({
    data: {
      walletId: wallet.id,
      type,
      amount: round2(amount),
      balanceAfter: newBalance,
      description,
      ...(reference ? { reference } : {}),
    },
  });
  // Dual-write: mirror the wallet movement into the double-entry ledger.
  // COD cash collected by couriers settles against CASH_CLEARING (not the
  // platform float) so physical cash and ledger balances reconcile (M-02).
  await postWalletMovement(tx, {
    walletTxId: walletTx.id,
    userId,
    amount: round2(amount),
    type,
    direction: LedgerDirection.CREDIT,
    counterKind,
    refType: reference ? 'Reference' : undefined,
    refId: reference,
    description,
  });
  return newBalance;
}

export interface SettlementResult {
  settled: boolean;
  reason?: string;
  merchantPayout?: number;
  courierEarning?: number;
  platformFee?: number;
  codOwedToSender?: number;
}

/**
 * Settle a delivered Delivery exactly once (conditional guard on settledAt).
 * Call after the delivery transitions to DELIVERED.
 */
export async function settleDelivery(
  prisma: PrismaClient,
  deliveryId: string,
): Promise<SettlementResult> {
  const delivery = await prisma.delivery.findUnique({ where: { id: deliveryId } });
  if (!delivery) return { settled: false, reason: 'DELIVERY_NOT_FOUND' };
  if (delivery.status !== 'DELIVERED') return { settled: false, reason: 'NOT_DELIVERED' };
  if (delivery.settledAt) return { settled: false, reason: 'ALREADY_SETTLED' };

  // merchantOrderId is a loose reference (no FK) — fetch separately
  const merchantOrder = delivery.merchantOrderId
    ? await prisma.merchantOrder.findUnique({
        where: { id: delivery.merchantOrderId },
        include: { merchant: { select: { userId: true, commissionRate: true } } },
      })
    : null;

  const subtotal = Number(merchantOrder?.subtotal ?? 0);
  const fare = Number(delivery.fare ?? 0);
  const commissionRate = Number(merchantOrder?.merchant?.commissionRate ?? 0.15);
  const commission = round2(subtotal * commissionRate);
  const merchantPayout = round2(subtotal - commission);
  const courierEarning = round2(fare);
  const codOwed = delivery.codAmount != null ? Number(delivery.codAmount) : 0;

  // Atomic claim + credits: only one settlement may win, and no wallet can be
  // credited unless the claim commits (and vice versa).
  const settled = await prisma.$transaction(async (tx) => {
    const claimed = await tx.delivery.updateMany({
      where: { id: deliveryId, status: 'DELIVERED', settledAt: null },
      data: {
        settledAt: new Date(),
        merchantPayout,
        courierEarning,
        platformFee: commission,
        ...(delivery.merchantOrderId ? {} : { codOwedToSender: codOwed || null }),
      },
    });
    if (claimed.count === 0) return false;

    // Merchant share (only for merchant orders)
    if (delivery.merchantOrderId && merchantOrder?.merchant?.userId) {
      await creditWalletTx(
        tx,
        merchantOrder.merchant.userId,
        merchantPayout,
        'MERCHANT_EARNING',
        `Order ${delivery.merchantOrderId.slice(-8)} payout (${round2(1 - commissionRate) * 100}% of goods)`,
        delivery.merchantOrderId,
      );
      // Sync order lifecycle: CREATED/CONFIRMED/READY → DELIVERED
      await tx.merchantOrder.updateMany({
        where: { id: delivery.merchantOrderId, status: { in: ['CREATED', 'CONFIRMED', 'READY'] } },
        data: { status: 'DELIVERED' },
      });
    }

    // Courier share (delivery fee) — only if a courier is assigned
    if (delivery.courierId && courierEarning > 0) {
      const courier = await tx.driverProfile.findUnique({
        where: { id: delivery.courierId },
        select: { userId: true },
      });
      if (courier) {
        await creditWalletTx(
          tx,
          courier.userId,
          courierEarning,
          'COURIER_EARNING',
          `Delivery ${deliveryId.slice(-8)} fee`,
          deliveryId,
        );
      }
    }
    return true;
  });
  if (!settled) return { settled: false, reason: 'ALREADY_SETTLED' };

  return { settled: true, merchantPayout, courierEarning, platformFee: commission, codOwedToSender: delivery.merchantOrderId ? undefined : codOwed };
}
