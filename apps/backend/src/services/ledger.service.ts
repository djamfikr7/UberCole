/**
 * ledger.service.ts — double-entry money core (single writer for new money).
 *
 * Every money movement is posted as a balanced transaction:
 *   Σ DEBIT amount == Σ CREDIT amount   (per currency)
 *
 * The database enforces the same invariant with a DEFERRED constraint trigger
 * (`LedgerEntry_balanced`), so an unbalanced posting can never be committed,
 * even if it bypasses this service. Entries and transactions are append-only.
 *
 * Balance convention
 * ------------------
 * `LedgerAccount.balance` is stored on the account's NORMAL side:
 *   - CREDIT-normal (liabilities / income):
 *       USER_WALLET, DRIVER_PAYABLE, MERCHANT_PAYABLE, AGENT_FLOAT,
 *       PLATFORM_REVENUE, CREDIT_GRANT
 *   - DEBIT-normal (assets / receivables / clearing):
 *       PLATFORM_FLOAT, CASH_CLEARING, DRIVER_ADVANCE, RIDER_RECEIVABLE
 *
 * A CREDIT on a credit-normal account increases its balance; a DEBIT on a
 * debit-normal account increases its balance. Everything else decreases it.
 *
 * Spendable accounts (USER_WALLET, DRIVER_PAYABLE, MERCHANT_PAYABLE,
 * CREDIT_GRANT) can never go negative. Cash-clearing and receivable accounts
 * may (they represent cash a driver/courier holds or owes).
 *
 * Dual-write period
 * -----------------
 * `Wallet.balance` remains a derived cache, updated by the same Prisma
 * transaction that posts the ledger entries. `reconcileWalletCaches()` proves
 * the cache matches the ledger; when every read path is migrated the cache
 * column can be dropped (see docs/integration/03-implementation-backlog.md).
 */

import type { Prisma } from '@prisma/client';
import {
  LedgerAccountKind,
  LedgerDirection,
  LedgerOwnerType,
} from '@prisma/client';

// Re-exported so callers do not need to import from @prisma/client directly.
export { LedgerAccountKind, LedgerDirection, LedgerOwnerType };

export type LedgerTx = Prisma.TransactionClient;

export interface LedgerPosting {
  ownerType: LedgerOwnerType;
  ownerId: string;
  kind: LedgerAccountKind;
  direction: LedgerDirection;
  /** Positive amount; decimals are rounded to 2 places (minor unit = centime). */
  amount: number | string | Prisma.Decimal;
}

export interface PostLedgerInput {
  /** Business event: TRIP_PAYMENT, CASH_SETTLEMENT, TOPUP, PAYOUT, REFUND, ... */
  type: string;
  /** Unique per business event: replaying it posts nothing new. */
  idempotencyKey: string;
  currency?: string;
  refType?: string;
  refId?: string;
  note?: string;
  createdBy?: string;
  postings: LedgerPosting[];
}

export interface PostedLedgerTxn {
  txnId: string;
  /** true when the idempotency key had already been posted. */
  replayed: boolean;
}

export type LedgerErrorCode =
  | 'EMPTY_POSTINGS'
  | 'INVALID_AMOUNT'
  | 'UNBALANCED'
  | 'INSUFFICIENT_FUNDS'
  | 'CONCURRENT_UPDATE'
  | 'MISSING_IDEMPOTENCY_KEY';

export class LedgerError extends Error {
  constructor(
    public readonly code: LedgerErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'LedgerError';
  }
}

/** Kinds whose balance is credit-normal (liabilities and income). */
const CREDIT_NORMAL: ReadonlySet<LedgerAccountKind> = new Set([
  LedgerAccountKind.USER_WALLET,
  LedgerAccountKind.DRIVER_PAYABLE,
  LedgerAccountKind.MERCHANT_PAYABLE,
  LedgerAccountKind.AGENT_FLOAT,
  LedgerAccountKind.PLATFORM_REVENUE,
  LedgerAccountKind.CREDIT_GRANT,
]);

/** Kinds that may never have a negative balance (money the owner can spend). */
const NON_NEGATIVE: ReadonlySet<LedgerAccountKind> = new Set([
  LedgerAccountKind.USER_WALLET,
  LedgerAccountKind.DRIVER_PAYABLE,
  LedgerAccountKind.MERCHANT_PAYABLE,
  LedgerAccountKind.CREDIT_GRANT,
]);

/** Convert a money amount to integer minor units (centimes), rejecting junk. */
export function toMinorUnits(amount: number | string | Prisma.Decimal): bigint {
  const asString = typeof amount === 'object' && 'toFixed' in amount
    ? amount.toFixed(2)
    : String(amount);

  if (!/^-?\d+(\.\d{1,2})?$/.test(asString.trim())) {
    throw new LedgerError('INVALID_AMOUNT', `Invalid money amount: ${asString}`);
  }

  const negative = asString.trim().startsWith('-');
  const [whole = '0', fraction = ''] = asString.trim().replace('-', '').split('.');
  const minor = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0').slice(0, 2));
  return negative ? -minor : minor;
}

/** Format integer minor units as a decimal string with 2 places. */
export function formatMinor(minor: bigint): string {
  const negative = minor < 0n;
  const abs = negative ? -minor : minor;
  const formatted = `${abs / 100n}.${(abs % 100n).toString().padStart(2, '0')}`;
  return negative ? `-${formatted}` : formatted;
}

/** Signed change to a normal-side balance for one posting. */
export function signedDeltaMinor(
  kind: LedgerAccountKind,
  direction: LedgerDirection,
  amountMinor: bigint,
): bigint {
  const creditNormal = CREDIT_NORMAL.has(kind);
  const increases = (direction === LedgerDirection.CREDIT) === creditNormal;
  return increases ? amountMinor : -amountMinor;
}

/** Throws unless the postings balance per currency. Pure, no DB. */
export function assertBalanced(postings: LedgerPosting[], currency: string): void {
  if (postings.length === 0) {
    throw new LedgerError('EMPTY_POSTINGS', 'A ledger transaction needs at least one posting');
  }

  let debit = 0n;
  let credit = 0n;
  for (const posting of postings) {
    const amount = toMinorUnits(posting.amount);
    if (amount <= 0n) {
      throw new LedgerError('INVALID_AMOUNT', `Posting amounts must be positive, got ${posting.amount}`);
    }
    if (posting.direction === LedgerDirection.DEBIT) debit += amount;
    else credit += amount;
  }

  if (debit !== credit) {
    throw new LedgerError(
      'UNBALANCED',
      `Unbalanced ledger postings in ${currency}: debits ${debit} != credits ${credit}`,
    );
  }
}

/** Deterministic key for a business event. */
export function ledgerKey(...parts: Array<string | number>): string {
  return parts.map((p) => String(p).trim()).join(':');
}

/**
 * Posts one balanced ledger transaction inside an existing Prisma transaction.
 *
 * Replay-safe: posting the same `idempotencyKey` twice creates nothing the
 * second time. Concurrency-safe: accounts use optimistic locking on `version`.
 */
export async function postLedgerTx(tx: LedgerTx, input: PostLedgerInput): Promise<PostedLedgerTxn> {
  if (!input.idempotencyKey || !input.idempotencyKey.trim()) {
    throw new LedgerError('MISSING_IDEMPOTENCY_KEY', 'idempotencyKey is required');
  }
  const currency = (input.currency ?? 'DZD').toUpperCase();
  assertBalanced(input.postings, currency);

  // Replay: already posted?
  const existing = await tx.ledgerTxn.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
  if (existing) return { txnId: existing.id, replayed: true };

  // Resolve wallets and accounts (get-or-create).
  const accountIds = new Map<string, string>(); // posting key → account id
  for (const posting of input.postings) {
    const key = `${posting.ownerType}:${posting.ownerId}:${posting.kind}`;
    if (accountIds.has(key)) continue;

    const wallet = await tx.ledgerWallet.upsert({
      where: {
        ownerType_ownerId_currency: {
          ownerType: posting.ownerType,
          ownerId: posting.ownerId,
          currency,
        },
      },
      create: { ownerType: posting.ownerType, ownerId: posting.ownerId, currency },
      update: {},
    });

    const account = await tx.ledgerAccount.upsert({
      where: { walletId_kind: { walletId: wallet.id, kind: posting.kind } },
      create: { walletId: wallet.id, kind: posting.kind, currency },
      update: {},
    });

    accountIds.set(key, account.id);
  }

  const ids = [...new Set(accountIds.values())].sort();

  // Optimistic-locking loop: re-read → compute → conditional update.
  const deltas = new Map<string, bigint>();
  for (const posting of input.postings) {
    const id = accountIds.get(`${posting.ownerType}:${posting.ownerId}:${posting.kind}`)!;
    const delta = signedDeltaMinor(posting.kind, posting.direction, toMinorUnits(posting.amount));
    deltas.set(id, (deltas.get(id) ?? 0n) + delta);
  }

  const balancesAfter = new Map<string, bigint>();

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const accounts = await tx.ledgerAccount.findMany({ where: { id: { in: ids } } });
    // Global lock order (sorted ids) prevents deadlocks between concurrent txns.
    accounts.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    let conflict = false;

    for (const account of accounts) {
      const delta = deltas.get(account.id) ?? 0n;
      if (delta === 0n) {
        balancesAfter.set(account.id, toMinorUnits(account.balance));
        continue;
      }

      // balance is Decimal(14,2) → convert to minor units via its string form.
      const current = toMinorUnits(account.balance.toString());
      const next = current + delta;
      if (NON_NEGATIVE.has(account.kind) && next < 0n) {
        throw new LedgerError(
          'INSUFFICIENT_FUNDS',
          `${account.kind} account ${account.id} would go negative (${next} minor units)`,
        );
      }

      const updated = await tx.ledgerAccount.updateMany({
        where: { id: account.id, version: account.version },
        data: {
          balance: formatMinor(next),
          version: account.version + 1,
        },
      });

      if (updated.count === 0) {
        conflict = true;
        break;
      }
      balancesAfter.set(account.id, next);
    }

    if (!conflict) break;
    if (attempt === 2) {
      throw new LedgerError('CONCURRENT_UPDATE', 'Ledger accounts kept changing; retry the transaction');
    }
  }

  // Create the transaction, tolerating a concurrent replay (unique key).
  let txnId: string;
  try {
    const txn = await tx.ledgerTxn.create({
      data: {
        type: input.type,
        idempotencyKey: input.idempotencyKey,
        currency,
        refType: input.refType,
        refId: input.refId,
        note: input.note,
        createdBy: input.createdBy,
      },
    });
    txnId = txn.id;
  } catch (error) {
    // P2002 = unique constraint: another transaction won the race.
    if ((error as { code?: string })?.code === 'P2002') {
      const winner = await tx.ledgerTxn.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
      if (winner) return { txnId: winner.id, replayed: true };
    }
    throw error;
  }

  await tx.ledgerEntry.createMany({
    data: input.postings.map((posting) => {
      const accountId = accountIds.get(`${posting.ownerType}:${posting.ownerId}:${posting.kind}`)!;
      const after = balancesAfter.get(accountId) ?? 0n;
      return {
        txnId,
        accountId,
        direction: posting.direction,
        amount: formatMinor(toMinorUnits(posting.amount)),
        balanceAfter: formatMinor(after),
        currency,
      };
    }),
  });

  return { txnId, replayed: false };
}

export interface WalletMovementInput {
  /** Id of the WalletTransaction row this posting mirrors (idempotency key). */
  walletTxId: string;
  userId: string;
  /** Always positive; `direction` describes the effect on the owner's balance. */
  amount: number | string | Prisma.Decimal;
  /** WalletTransaction.type, used for the ledger txn type and account kind. */
  type: string;
  /** CREDIT = money into the wallet, DEBIT = money out of it. */
  direction: LedgerDirection;
  ownerKind?: LedgerAccountKind;
  counterKind?: LedgerAccountKind;
  refType?: string;
  refId?: string;
  description?: string;
}

/**
 * Ledger account kind for a wallet-owner movement. The Wallet model is one row
 * per user, so the kind only affects reporting, never reconciliation.
 */
export function ownerKindForWalletType(type: string): LedgerAccountKind {
  switch (type) {
    case 'MERCHANT_EARNING':
    case 'MERCHANT_PAYOUT':
      return LedgerAccountKind.MERCHANT_PAYABLE;
    case 'TRIP_EARNING':
    case 'COURIER_EARNING':
    case 'TIP_RECEIVED':
    case 'DRIVER_BONUS':
      return LedgerAccountKind.DRIVER_PAYABLE;
    default:
      return LedgerAccountKind.USER_WALLET;
  }
}

/**
 * Mirrors one `WalletTransaction` into the ledger, inside the same Prisma
 * transaction. Idempotency key = wallet transaction id, so exactly one ledger
 * transaction exists per wallet movement.
 *
 * Counter-account defaults to PLATFORM_FLOAT (platform treasury). For a
 * rider→driver transfer (tip) the pair of movements nets out on platform float,
 * so the two wallets still move exactly the transferred amount.
 */
export async function postWalletMovement(
  tx: LedgerTx,
  input: WalletMovementInput,
): Promise<PostedLedgerTxn> {
  const ownerKind = input.ownerKind ?? ownerKindForWalletType(input.type);
  const counterKind = input.counterKind ?? LedgerAccountKind.PLATFORM_FLOAT;
  const credit = input.direction === LedgerDirection.CREDIT;

  return postLedgerTx(tx, {
    type: input.type,
    idempotencyKey: `wallet-tx:${input.walletTxId}`,
    refType: input.refType,
    refId: input.refId,
    note: input.description,
    postings: [
      {
        ownerType: LedgerOwnerType.USER,
        ownerId: input.userId,
        kind: ownerKind,
        direction: credit ? LedgerDirection.CREDIT : LedgerDirection.DEBIT,
        amount: input.amount,
      },
      {
        ownerType: LedgerOwnerType.PLATFORM,
        ownerId: 'platform',
        kind: counterKind,
        direction: credit ? LedgerDirection.DEBIT : LedgerDirection.CREDIT,
        amount: input.amount,
      },
    ],
  });
}

/** Current normal-side balance of one account (0 when it does not exist). */export async function getAccountBalance(
  prisma: Prisma.TransactionClient,
  ownerType: LedgerOwnerType,
  ownerId: string,
  kind: LedgerAccountKind,
  currency = 'DZD',
): Promise<number> {
  const wallet = await prisma.ledgerWallet.findUnique({
    where: { ownerType_ownerId_currency: { ownerType, ownerId, currency } },
  });
  if (!wallet) return 0;
  const account = await prisma.ledgerAccount.findUnique({
    where: { walletId_kind: { walletId: wallet.id, kind } },
  });
  return account ? Number(account.balance) : 0;
}

export interface WalletReconciliationRow {
  walletId: string;
  userId: string;
  cachedBalance: number;
  ledgerBalance: number;
  difference: number;
}

/**
 * Compares `Wallet.balance` (derived cache) with the sum of the user's
 * spendable ledger accounts. Any row in the result is a cache drift that must
 * be investigated before `Wallet.balance` can be dropped.
 */
export async function reconcileWalletCaches(
  prisma: Prisma.TransactionClient | import('@prisma/client').PrismaClient,
): Promise<WalletReconciliationRow[]> {
  const wallets = await prisma.wallet.findMany({ select: { id: true, userId: true, balance: true } });
  const ledgerWallets = await prisma.ledgerWallet.findMany({
    where: { ownerType: LedgerOwnerType.USER },
    include: { accounts: true },
  });

  const byOwner = new Map<string, number>();
  for (const lw of ledgerWallets) {
    const total = lw.accounts
      .filter((a) =>
        a.kind === LedgerAccountKind.USER_WALLET ||
        a.kind === LedgerAccountKind.DRIVER_PAYABLE ||
        a.kind === LedgerAccountKind.MERCHANT_PAYABLE,
      )
      .reduce((sum, a) => sum + Number(a.balance), 0);
    byOwner.set(lw.ownerId, total);
  }

  const rows: WalletReconciliationRow[] = [];
  for (const wallet of wallets) {
    const cached = Number(wallet.balance);
    const ledger = byOwner.get(wallet.userId) ?? 0;
    const difference = Math.round((cached - ledger) * 100) / 100;
    if (difference !== 0) {
      rows.push({ walletId: wallet.id, userId: wallet.userId, cachedBalance: cached, ledgerBalance: ledger, difference });
    }
  }
  return rows;
}
