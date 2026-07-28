/**
 * UberCole Wallet Routes
 * Balance, top-up, transactions, withdrawal
 */

import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';

const topUpSchema = z.object({
  amount: z.number().positive().max(500),
  paymentMethod: z.enum(['CASH']).default('CASH'),
});

const withdrawSchema = z.object({
  amount: z.number().positive(),
  destination: z.string().optional(),
});

export const walletRoutes: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const { prisma } = fastify as any;

  // GET /wallet — get user wallet
  fastify.get('/', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    let wallet = await prisma.wallet.findUnique({
      where: { userId: (request.user as any).userId },
      include: { transactions: { orderBy: { createdAt: 'desc' }, take: 50 } },
    });

    if (!wallet) {
      wallet = await prisma.wallet.create({ data: { userId: (request.user as any).userId }, include: { transactions: true } });
    }

    return reply.send({ wallet });
  });

  // POST /wallet/topup
  fastify.post('/topup', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    const parseResult = topUpSchema.safeParse(request.body);
    if (!parseResult.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });

    const { amount, paymentMethod } = parseResult.data;
    let wallet = await prisma.wallet.findUnique({ where: { userId: (request.user as any).userId } });
    if (!wallet) wallet = await prisma.wallet.create({ data: { userId: (request.user as any).userId } });

    const newBalance = Number(wallet.balance) + amount;

    // Atomic: update balance + create transaction in a single DB transaction
    const updatedWallet = await prisma.$transaction(async (tx: any) => {
      const w = await tx.wallet.update({ where: { id: wallet.id }, data: { balance: newBalance } });
      await tx.walletTransaction.create({
        data: { walletId: wallet.id, type: 'TOP_UP', amount, balanceAfter: newBalance, description: `Top-up via ${paymentMethod}` },
      });
      return w;
    });

    return reply.send({ wallet: updatedWallet });
  });

  // POST /wallet/withdraw — drivers only
  fastify.post('/withdraw', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    if ((request.user as any).role !== 'DRIVER') return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only drivers can withdraw' });
    const parseResult = withdrawSchema.safeParse(request.body);
    if (!parseResult.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });

    const { amount } = parseResult.data;
    const wallet = await prisma.wallet.findUnique({ where: { userId: (request.user as any).userId } });
    if (!wallet) return reply.status(404).send({ error: 'WALLET_NOT_FOUND' });
    if (Number(wallet.balance) < amount) return reply.status(422).send({ error: 'INSUFFICIENT_FUNDS' });

    const newBalance = Number(wallet.balance) - amount;

    // Atomic: deduct balance + create transaction in a single DB transaction
    const updatedWallet = await prisma.$transaction(async (tx: any) => {
      const w = await tx.wallet.update({ where: { id: wallet.id }, data: { balance: newBalance } });
      await tx.walletTransaction.create({ data: { walletId: wallet.id, type: 'WITHDRAWAL', amount, balanceAfter: newBalance, description: 'Driver withdrawal' } });
      return w;
    });

    return reply.send({ wallet: updatedWallet });
  });

  // GET /wallet/transactions
  fastify.get('/transactions', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    const { page = '1', limit = '20' } = request.query as any;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const wallet = await prisma.wallet.findUnique({ where: { userId: (request.user as any).userId } });
    if (!wallet) return reply.send({ transactions: [], pagination: { page: 1, total: 0 } });

    const [transactions, total] = await Promise.all([
      prisma.walletTransaction.findMany({ where: { walletId: wallet.id }, skip, take: parseInt(limit), orderBy: { createdAt: 'desc' } }),
      prisma.walletTransaction.count({ where: { walletId: wallet.id } }),
    ]);

    return reply.send({ transactions, pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) } });
  });
};
