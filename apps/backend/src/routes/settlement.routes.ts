/**
 * settlement.routes.ts — G1 Settlement Engine endpoints
 *
 * Merchant/courier earnings, payout requests (admin-confirmed cash-out),
 * platform settlement overview, COD sender obligations, merchant management.
 *
 * Endpoints (all under /api/v1):
 *  GET  /merchants/me/settlements        settled orders + split (merchant)
 *  POST /payouts                         request cash-out (MERCHANT|DRIVER)
 *  GET  /payouts/me                      my payout requests
 *  GET  /admin/payouts                   all payout requests (status filter)
 *  POST /admin/payouts/:id/confirm       debit wallet + confirm
 *  POST /admin/payouts/:id/reject        reject with reason
 *  GET  /admin/settlement/overview       platform totals (merchant/courier/commission/COD owed)
 *  GET  /admin/settlements               settled deliveries with splits
 *  POST /admin/deliveries/:id/pay-sender credit sender wallet for collected COD
 *  GET  /admin/merchants                 merchant registry (orders/revenue)
 *  POST /admin/merchants/:id/suspend     suspend a merchant
 *  PATCH /admin/merchants/:id/commission update commission rate
 */

import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { creditWalletTx, computeMerchantNet } from '../services/settlement.service.js';
import { LedgerAccountKind, LedgerDirection, postWalletMovement } from '../services/ledger.service.js';

const payoutSchema = z.object({
  amount: z.number().min(1).max(10_000_000),
  method: z.enum(['CASH', 'BANK']).default('CASH'),
  reference: z.string().max(200).optional(),
});

const round2 = (n: number): number => Math.round(n * 100) / 100;

class InsufficientFundsError extends Error {}

export const settlementRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma, authenticate, authorize } = fastify as unknown as {
    prisma: import('@prisma/client').PrismaClient;
    authenticate: (req: unknown) => void;
    authorize: (roles: string[]) => (req: unknown) => void;
  };

  // ── Merchant: my settled orders ───────────────────────────────────────
  fastify.get('/merchants/me/settlements', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const merchant = await prisma.merchant.findUnique({ where: { userId }, select: { id: true, commissionRate: true } });
    if (!merchant) return reply.status(404).send({ error: 'NOT_FOUND', message: 'No merchant account' });
    const orders = await prisma.merchantOrder.findMany({
      where: { merchantId: merchant.id, status: 'DELIVERED' },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    const totals = orders.reduce(
      (acc, o) => ({ subtotal: acc.subtotal + Number(o.subtotal), fee: acc.fee + Number(o.deliveryFee) }),
      { subtotal: 0, fee: 0 },
    );
    const rate = Number(merchant.commissionRate ?? 0.15);
    const merchantPayoutNet = round2(orders.reduce((sum, o) => sum + computeMerchantNet(Number(o.subtotal), rate), 0));
    return reply.send({ orders, totals: { subtotal: round2(totals.subtotal), deliveryFees: round2(totals.fee), merchantPayoutNet } });
  });

  // ── Payout requests (merchant/driver cash-out) ────────────────────────
  fastify.post('/payouts', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId, role } = request.user as { userId: string; role: string };
    if (role !== 'MERCHANT' && role !== 'DRIVER') {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only merchants and drivers can request payouts' });
    }
    const parse = payoutSchema.safeParse(request.body);
    if (!parse.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parse.error.flatten() });
    const wallet = await prisma.wallet.findUnique({ where: { userId } });
    if (!wallet || Number(wallet.balance) < parse.data.amount) {
      return reply.status(422).send({ error: 'INSUFFICIENT_FUNDS', message: 'Wallet balance is lower than the requested amount' });
    }
    const payout = await prisma.payoutRequest.create({
      data: {
        userId,
        role,
        amount: parse.data.amount,
        method: parse.data.method,
        ...(parse.data.reference !== undefined ? { reference: parse.data.reference } : {}),
      },
    });
    return reply.status(201).send({ payout });
  });

  fastify.get('/payouts/me', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const payouts = await prisma.payoutRequest.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 50 });
    return reply.send({ payouts });
  });

  // ── Admin: payout queue ───────────────────────────────────────────────
  fastify.get('/admin/payouts', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const query = request.query as { status?: string };
    const where: Record<string, unknown> = {};
    if (query.status) where.status = query.status;
    const payouts = await prisma.payoutRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { user: { select: { fullName: true, email: true, phone: true } } },
    });
    return reply.send({ payouts });
  });

  fastify.post('/admin/payouts/:id/confirm', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { userId: adminId } = request.user as { userId: string };
    const payout = await prisma.payoutRequest.findUnique({ where: { id } });
    if (!payout) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Payout not found' });
    if (payout.status !== 'PENDING') return reply.status(409).send({ error: 'ALREADY_PROCESSED', message: `Payout is ${payout.status}` });

    try {
      const confirmed = await prisma.$transaction(async (tx) => {
        const claimed = await tx.payoutRequest.updateMany({
          where: { id, status: 'PENDING' },
          data: { status: 'CONFIRMED', confirmedBy: adminId, confirmedAt: new Date() },
        });
        if (claimed.count === 0) return false;

        const amount = Number(payout.amount);
        const debited = await tx.wallet.updateMany({
          where: { userId: payout.userId, balance: { gte: amount } },
          data: { balance: { decrement: amount } },
        });
        if (debited.count === 0) throw new InsufficientFundsError();

        const updatedWallet = await tx.wallet.findUniqueOrThrow({ where: { userId: payout.userId } });
        const newBalance = Number(updatedWallet.balance);
        const walletTx = await tx.walletTransaction.create({
          data: {
            walletId: updatedWallet.id,
            type: 'WITHDRAWAL',
            amount: -round2(amount),
            balanceAfter: newBalance,
            description: `${payout.role} payout (${payout.method})`,
            reference: payout.id,
          },
        });
        await postWalletMovement(tx, {
          walletTxId: walletTx.id,
          userId: payout.userId,
          amount,
          type: 'WITHDRAWAL',
          direction: LedgerDirection.DEBIT,
          // Debit the account the money was actually earned into.
          ownerKind:
            payout.role === 'MERCHANT'
              ? LedgerAccountKind.MERCHANT_PAYABLE
              : payout.role === 'DRIVER'
                ? LedgerAccountKind.DRIVER_PAYABLE
                : LedgerAccountKind.USER_WALLET,
          refType: 'PayoutRequest',
          refId: payout.id,
        });
        return true;
      });
      if (!confirmed) return reply.status(409).send({ error: 'ALREADY_PROCESSED', message: `Payout is ${payout.status}` });
      return reply.send({ confirmed: true, payoutId: id });
    } catch (err) {
      if (err instanceof InsufficientFundsError) {
        return reply.status(422).send({ error: 'INSUFFICIENT_FUNDS', message: 'Wallet balance is lower than the payout amount' });
      }
      throw err;
    }
  });

  fastify.post('/admin/payouts/:id/reject', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = (request.body ?? {}) as { reason?: string };
    const payout = await prisma.payoutRequest.findUnique({ where: { id } });
    if (!payout) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Payout not found' });
    if (payout.status !== 'PENDING') return reply.status(409).send({ error: 'ALREADY_PROCESSED' });
    const updated = await prisma.payoutRequest.update({
      where: { id },
      data: { status: 'REJECTED', rejectionReason: body.reason ?? 'Rejected by admin' },
    });
    return reply.send({ payout: updated });
  });

  // ── Admin: settlement oversight ───────────────────────────────────────
  fastify.get('/admin/settlement/overview', { preHandler: [authorize(['ADMIN'])] }, async (_request, reply) => {
    const [settledDeliveries, merchantTotal, courierTotal, commissionTotal, codOwed] = await Promise.all([
      prisma.delivery.count({ where: { settledAt: { not: null } } }),
      prisma.delivery.aggregate({ where: { settledAt: { not: null } }, _sum: { merchantPayout: true } }),
      prisma.delivery.aggregate({ where: { settledAt: { not: null } }, _sum: { courierEarning: true } }),
      prisma.delivery.aggregate({ where: { settledAt: { not: null } }, _sum: { platformFee: true } }),
      prisma.delivery.aggregate({ where: { codOwedToSender: { not: null }, senderPaidAt: null }, _sum: { codOwedToSender: true } }),
    ]);
    const pendingPayouts = await prisma.payoutRequest.count({ where: { status: 'PENDING' } });
    return reply.send({
      overview: {
        settledDeliveries,
        merchantPayouts: round2(Number(merchantTotal._sum.merchantPayout ?? 0)),
        courierEarnings: round2(Number(courierTotal._sum.courierEarning ?? 0)),
        platformCommission: round2(Number(commissionTotal._sum.platformFee ?? 0)),
        codOwedToSenders: round2(Number(codOwed._sum.codOwedToSender ?? 0)),
        pendingPayouts,
      },
    });
  });

  fastify.get('/admin/settlements', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const query = request.query as { page?: string; limit?: string };
    const limit = Math.min(parseInt(query.limit ?? '50', 10) || 50, 200);
    const page = Math.max(parseInt(query.page ?? '1', 10) || 1, 1);
    const [deliveries, total] = await Promise.all([
      prisma.delivery.findMany({
        where: { settledAt: { not: null } },
        orderBy: { settledAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.delivery.count({ where: { settledAt: { not: null } } }),
    ]);
    return reply.send({ deliveries, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  });

  // ── Admin: pay the sender their collected COD ─────────────────────────
  fastify.post('/admin/deliveries/:id/pay-sender', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const delivery = await prisma.delivery.findUnique({ where: { id } });
    if (!delivery) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Delivery not found' });
    if (!delivery.codOwedToSender || delivery.senderPaidAt) {
      return reply.status(409).send({ error: 'INVALID_STATE', message: 'No outstanding COD obligation for this delivery' });
    }
    const amount = Number(delivery.codOwedToSender);
    const paid = await prisma.$transaction(async (tx) => {
      const claimed = await tx.delivery.updateMany({
        where: { id, senderPaidAt: null, codOwedToSender: { not: null } },
        data: { senderPaidAt: new Date() },
      });
      if (claimed.count === 0) return false;
      await creditWalletTx(
        tx,
        delivery.senderId,
        amount,
        'COD_EARNING',
        `COD collected for delivery ${id.slice(-8)}`,
        id,
      );
      return true;
    });
    if (!paid) return reply.status(409).send({ error: 'ALREADY_PAID' });
    return reply.send({ paid: true, amount });
  });

  // ── Admin: merchant registry & management ──────────────────────────────
  fastify.get('/admin/merchants', { preHandler: [authorize(['ADMIN'])] }, async (_request, reply) => {
    const merchants = await prisma.merchant.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { _count: { select: { orders: true, items: true } } },
    });
    // Merchant.userId is a loose reference — fetch users separately
    const userIds = [...new Set(merchants.map((m) => m.userId))];
    const users = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, fullName: true, email: true, phone: true, status: true },
    });
    const userMap = new Map(users.map((u) => [u.id, u]));
    const orders = await prisma.merchantOrder.groupBy({ by: ['merchantId'], _sum: { total: true } });
    const revenueByMerchant = new Map(orders.map((o) => [o.merchantId, Number(o._sum.total ?? 0)]));
    return reply.send({
      merchants: merchants.map((m) => ({
        id: m.id,
        name: m.name,
        kind: m.kind,
        status: m.status,
        commissionRate: m.commissionRate,
        ratingAvg: m.ratingAvg,
        createdAt: m.createdAt,
        user: userMap.get(m.userId) ?? null,
        orderCount: m._count.orders,
        itemCount: m._count.items,
        revenue: round2(revenueByMerchant.get(m.id) ?? 0),
      })),
    });
  });

  fastify.post('/admin/merchants/:id/suspend', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = (request.body ?? {}) as { suspended?: boolean };
    const suspend = body.suspended !== false;
    const merchant = await prisma.merchant.update({
      where: { id },
      data: { status: suspend ? 'SUSPENDED' : 'ACTIVE' },
    });
    return reply.send({ merchant });
  });

  fastify.patch('/admin/merchants/:id/commission', { preHandler: [authorize(['ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parse = z.object({ commissionRate: z.number().min(0).max(0.5) }).safeParse(request.body);
    if (!parse.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parse.error.flatten() });
    const merchant = await prisma.merchant.update({ where: { id }, data: { commissionRate: parse.data.commissionRate } });
    return reply.send({ merchant });
  });
};
