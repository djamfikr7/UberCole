/**
 * UberCole Wallet Routes
 * Balance, top-up, transactions, withdrawal
 */

import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { LedgerAccountKind, LedgerDirection, postWalletMovement } from '../services/ledger.service.js';

const topUpSchema = z.object({
  amount: z.number().positive().max(500),
  paymentMethod: z.enum(['CASH']).default('CASH'),
  reference: z.string().max(200).optional(),
  note: z.string().max(500).optional(),
});

const withdrawSchema = z.object({
  amount: z.number().positive(),
  destination: z.string().optional(),
});

class InsufficientFundsError extends Error {}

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

  // POST /wallet/topup — request a cash top-up.
  // Cash economy: this creates a PENDING top-up request. The balance is NOT credited
  // here — it is credited only when an admin/agent confirms the cash was received
  // (POST /admin/wallet-topups/:id/confirm). This prevents unconditional balance minting.
  fastify.post('/topup', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    const parseResult = topUpSchema.safeParse(request.body);
    if (!parseResult.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });

    const { amount, paymentMethod, reference, note } = parseResult.data;
    const userId = (request.user as any).userId;

    // Ensure a wallet exists for the user
    let wallet = await prisma.wallet.findUnique({ where: { userId } });
    if (!wallet) wallet = await prisma.wallet.create({ data: { userId } });

    const topUp = await prisma.walletTopUp.create({
      data: { userId, amount, paymentMethod, reference, note, status: 'PENDING' },
    });

    return reply.status(201).send({
      topUp,
      message: 'Top-up request created. Pay the amount in cash to an agent; your balance is credited once the payment is confirmed.',
    });
  });

  // GET /wallet/topups — my top-up requests (optionally filter by status)
  fastify.get('/topups', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    const { status } = request.query as { status?: string };
    const where: Record<string, unknown> = { userId: (request.user as any).userId };
    if (status) where.status = status;
    const topUps = await prisma.walletTopUp.findMany({ where, orderBy: { createdAt: 'desc' }, take: 50 });
    return reply.send({ topUps });
  });

  // POST /wallet/withdraw — drivers only
  fastify.post('/withdraw', { preHandler: [(fastify as any).authenticate] }, async (request, reply) => {
    if ((request.user as any).role !== 'DRIVER') return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only drivers can withdraw' });
    const parseResult = withdrawSchema.safeParse(request.body);
    if (!parseResult.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });

    const { amount, destination } = parseResult.data;
    const userId = (request.user as any).userId;

    // Atomic: conditional debit + PayoutRequest creation in a single DB
    // transaction. Two concurrent withdrawals cannot both spend the same balance.
    let updatedWallet;
    try {
      updatedWallet = await prisma.$transaction(async (tx: any) => {
        const debited = await tx.wallet.updateMany({
          where: { userId, balance: { gte: amount } },
          data: { balance: { decrement: amount } },
        });
        if (debited.count === 0) throw new InsufficientFundsError();

        const w = await tx.wallet.findUniqueOrThrow({ where: { userId } });
        const newBalance = Number(w.balance);
        const walletTx = await tx.walletTransaction.create({
          data: {
            walletId: w.id,
            type: 'WITHDRAWAL',
            amount: -amount,
            balanceAfter: newBalance,
            description: 'Driver withdrawal',
          },
        });
        await postWalletMovement(tx, {
          walletTxId: walletTx.id,
          userId,
          amount,
          type: 'WITHDRAWAL',
          direction: LedgerDirection.DEBIT,
          // Drivers earn into DRIVER_PAYABLE; debit that account, not USER_WALLET.
          ownerKind: LedgerAccountKind.DRIVER_PAYABLE,
        });
        const payout = await tx.payoutRequest.create({
          data: {
            userId,
            role: 'DRIVER',
            amount,
            method: 'CASH',
            ...(destination ? { reference: destination } : {}),
          },
        });
        return { wallet: w, payout };
      });
    } catch (err) {
      if (err instanceof InsufficientFundsError) {
        return reply.status(422).send({ error: 'INSUFFICIENT_FUNDS' });
      }
      throw err;
    }

    return reply.send({ wallet: updatedWallet.wallet, payout: updatedWallet.payout });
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
