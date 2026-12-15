/**
 * ledger.integration.test.ts — database-backed guarantees of the double-entry
 * money core (backlog P0-1).
 *
 * Requires a migrated PostgreSQL database:
 *   TEST_DATABASE_URL=postgresql://ubercole:ubercole@localhost:5432/ubercole_test
 *
 * Ledger rows are append-only by design, so each run uses a unique namespace
 * in the idempotency keys and never deletes anything.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import {
  postLedgerTx,
  reconcileWalletCaches,
  LedgerError,
  LedgerAccountKind as K,
  LedgerDirection as D,
} from '../services/ledger.service.js';

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.TEST_DATABASE_URL || 'postgresql://ubercole:ubercole@localhost:5432/ubercole_test' } },
} as any);

const run = `ledger-it-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
const rider = `rider-${run}`;
const driver = `driver-${run}`;
const merchant = `merchant-${run}`;

beforeAll(async () => {
  // Give the rider wallet an opening balance through the ledger itself.
  await prisma.$transaction(async (tx) => {
    await postLedgerTx(tx, {
      type: 'OPENING_BALANCE',
      idempotencyKey: `${run}:opening`,
      postings: [
        { ownerType: 'PLATFORM', ownerId: 'platform', kind: K.PLATFORM_FLOAT, direction: D.DEBIT, amount: 500 },
        { ownerType: 'USER', ownerId: rider, kind: K.USER_WALLET, direction: D.CREDIT, amount: 500 },
      ],
    });
  });
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function balance(ownerType: 'USER' | 'PLATFORM' | 'MERCHANT', ownerId: string, kind: K): Promise<number> {
  const wallet = await prisma.ledgerWallet.findUnique({
    where: { ownerType_ownerId_currency: { ownerType, ownerId, currency: 'DZD' } },
  });
  if (!wallet) return 0;
  const account = await prisma.ledgerAccount.findUnique({ where: { walletId_kind: { walletId: wallet.id, kind } } });
  return account ? Number(account.balance) : 0;
}

describe('double-entry ledger (P0-1)', () => {
  it('posts a balanced transaction and updates every account', async () => {
    // The platform account accumulates across runs, so assert deltas.
    const revenueBefore = await balance('PLATFORM', 'platform', K.PLATFORM_REVENUE);

    await prisma.$transaction(async (tx) => {
      const result = await postLedgerTx(tx, {
        type: 'TRIP_PAYMENT',
        idempotencyKey: `${run}:trip-1`,
        refType: 'Trip',
        refId: `${run}-trip-1`,
        postings: [
          { ownerType: 'USER', ownerId: rider, kind: K.USER_WALLET, direction: D.DEBIT, amount: 100 },
          { ownerType: 'USER', ownerId: driver, kind: K.DRIVER_PAYABLE, direction: D.CREDIT, amount: 75 },
          { ownerType: 'PLATFORM', ownerId: 'platform', kind: K.PLATFORM_REVENUE, direction: D.CREDIT, amount: 25 },
        ],
      });
      expect(result.replayed).toBe(false);
    });

    expect(await balance('USER', rider, K.USER_WALLET)).toBe(400);
    expect(await balance('USER', driver, K.DRIVER_PAYABLE)).toBe(75);
    expect(await balance('PLATFORM', 'platform', K.PLATFORM_REVENUE)).toBe(revenueBefore + 25);
  });

  it('rejects an unbalanced posting at the database level', async () => {
    // Bypass the service: write the transaction and entries directly, so the
    // deferred constraint trigger is what must reject it at COMMIT.
    const txnId = `${run}-unbalanced-txn`;
    const wallet = await prisma.ledgerWallet.findUnique({
      where: { ownerType_ownerId_currency: { ownerType: 'USER', ownerId: rider, currency: 'DZD' } },
    });
    const account = await prisma.ledgerAccount.findUnique({
      where: { walletId_kind: { walletId: wallet!.id, kind: K.USER_WALLET } },
    });

    await expect(
      prisma.$transaction(async (tx) => {
        await tx.ledgerTxn.create({
          data: { id: txnId, type: 'RAW_TEST', idempotencyKey: `${run}:raw-unbalanced`, currency: 'DZD' },
        });
        await tx.ledgerEntry.create({
          data: {
            txnId,
            accountId: account!.id,
            direction: 'CREDIT',
            amount: '10.00',
            balanceAfter: '0.00',
            currency: 'DZD',
          },
        });
      }),
    ).rejects.toThrow(/unbalanced/);
  });

  it('rejects a transaction with no entries', async () => {
    await expect(
      prisma.$transaction(async (tx) => {
        await tx.ledgerTxn.create({
          data: { id: `${run}-empty-txn`, type: 'RAW_TEST', idempotencyKey: `${run}:raw-empty`, currency: 'DZD' },
        });
      }),
    ).rejects.toThrow(/has no entries/);
  });

  it('is replay-safe: the same idempotency key posts once', async () => {
    const before = await balance('USER', rider, K.USER_WALLET);

    const first = await prisma.$transaction((tx) =>
      postLedgerTx(tx, {
        type: 'TOPUP',
        idempotencyKey: `${run}:replay`,
        postings: [
          { ownerType: 'PLATFORM', ownerId: 'platform', kind: K.PLATFORM_FLOAT, direction: D.DEBIT, amount: 50 },
          { ownerType: 'USER', ownerId: rider, kind: K.USER_WALLET, direction: D.CREDIT, amount: 50 },
        ],
      }),
    );
    const second = await prisma.$transaction((tx) =>
      postLedgerTx(tx, {
        type: 'TOPUP',
        idempotencyKey: `${run}:replay`,
        postings: [
          { ownerType: 'PLATFORM', ownerId: 'platform', kind: K.PLATFORM_FLOAT, direction: D.DEBIT, amount: 50 },
          { ownerType: 'USER', ownerId: rider, kind: K.USER_WALLET, direction: D.CREDIT, amount: 50 },
        ],
      }),
    );

    expect(first.replayed).toBe(false);
    expect(second.replayed).toBe(true);
    expect(second.txnId).toBe(first.txnId);
    expect(await balance('USER', rider, K.USER_WALLET)).toBe(before + 50);
  });

  it('refuses to overdraw a spendable account', async () => {
    const available = await balance('USER', driver, K.DRIVER_PAYABLE);
    await expect(
      prisma.$transaction((tx) =>
        postLedgerTx(tx, {
          type: 'PAYOUT',
          idempotencyKey: `${run}:overdraw`,
          postings: [
            { ownerType: 'USER', ownerId: driver, kind: K.DRIVER_PAYABLE, direction: D.DEBIT, amount: available + 1 },
            { ownerType: 'PLATFORM', ownerId: 'platform', kind: K.PLATFORM_FLOAT, direction: D.CREDIT, amount: available + 1 },
          ],
        }),
      ),
    ).rejects.toThrow(LedgerError);
  });

  it('serialises concurrent spenders: two parallel withdrawals cannot overdraw', async () => {
    await prisma.$transaction((tx) =>
      postLedgerTx(tx, {
        type: 'TOPUP',
        idempotencyKey: `${run}:concurrency-funding`,
        postings: [
          { ownerType: 'PLATFORM', ownerId: 'platform', kind: K.PLATFORM_FLOAT, direction: D.DEBIT, amount: 100 },
          { ownerType: 'USER', ownerId: merchant, kind: K.MERCHANT_PAYABLE, direction: D.CREDIT, amount: 100 },
        ],
      }),
    );

    const spend = (key: string) =>
      prisma.$transaction((tx) =>
        postLedgerTx(tx, {
          type: 'PAYOUT',
          idempotencyKey: `${run}:${key}`,
          postings: [
            { ownerType: 'USER', ownerId: merchant, kind: K.MERCHANT_PAYABLE, direction: D.DEBIT, amount: 80 },
            { ownerType: 'PLATFORM', ownerId: 'platform', kind: K.PLATFORM_FLOAT, direction: D.CREDIT, amount: 80 },
          ],
        }),
      );

    const results = await Promise.allSettled([spend('withdraw-a'), spend('withdraw-b')]);
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(await balance('USER', merchant, K.MERCHANT_PAYABLE)).toBe(20);
  });

  it('keeps entries append-only', async () => {
    const entry = await prisma.ledgerEntry.findFirst({ where: { txn: { idempotencyKey: `${run}:trip-1` } } });
    await expect(
      prisma.ledgerEntry.update({ where: { id: entry!.id }, data: { amount: '1.00' } }),
    ).rejects.toThrow(/append-only/i);
    await expect(prisma.ledgerEntry.delete({ where: { id: entry!.id } })).rejects.toThrow(/append-only/i);
  });

  it('reconciles Wallet caches against ledger accounts (reports drift)', async () => {
    // A Wallet with no ledger counterpart must be reported as drift, and a
    // matching one must not.
    const user = await prisma.user.create({
      data: { email: `${run}@ledger.test`, fullName: 'Ledger IT', role: 'RIDER', passwordHash: 'not-a-real-hash' },
    });
    await prisma.wallet.create({ data: { userId: user.id, balance: 123.45 } });

    const drift = await reconcileWalletCaches(prisma);
    const row = drift.find((r) => r.userId === user.id);
    expect(row).toBeDefined();
    expect(row!.difference).toBe(123.45);

    // Clean up the two test rows (not ledger rows).
    await prisma.wallet.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } });
  });
});
