/**
 * ledger-reconcile.ts — proves the Wallet cache still matches the ledger.
 *
 * Usage (from apps/backend):
 *   npm run ledger:reconcile
 *
 * Exit codes: 0 = no drift, 1 = drift found (or the ledger is not migrated),
 * 2 = unexpected error.
 *
 * Run it after any money-path change. While the dual-write period lasts,
 * `Wallet.balance` is a cache of the ledger; a non-zero difference is a bug in
 * one of the writers, and must be fixed before the cache column is dropped.
 */

import { PrismaClient } from '@prisma/client';
import { reconcileWalletCaches } from '../services/ledger.service.js';

async function main(): Promise<number> {
  const prisma = new PrismaClient();
  try {
    const drift = await reconcileWalletCaches(prisma);

    if (drift.length === 0) {
      console.log('ledger reconcile: OK — every Wallet.balance matches its ledger accounts');
      return 0;
    }

    console.error(`ledger reconcile: DRIFT in ${drift.length} wallet(s)`);
    console.error('walletId                                  userId                                    cached        ledger       difference');
    for (const row of drift) {
      console.error(
        `${row.walletId.padEnd(42)}${row.userId.padEnd(42)}${String(row.cachedBalance).padStart(12)}${String(row.ledgerBalance).padStart(14)}${String(row.difference).padStart(15)}`,
      );
    }
    return 1;
  } catch (error) {
    console.error('ledger reconcile: FAILED', error);
    return 2;
  } finally {
    await prisma.$disconnect();
  }
}

main().then((code) => process.exit(code));
