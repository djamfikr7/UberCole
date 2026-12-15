-- CreateEnum
CREATE TYPE "LedgerOwnerType" AS ENUM ('USER', 'MERCHANT', 'DRIVER', 'AGENT', 'PLATFORM');

-- CreateEnum
CREATE TYPE "LedgerAccountKind" AS ENUM ('USER_WALLET', 'DRIVER_PAYABLE', 'MERCHANT_PAYABLE', 'AGENT_FLOAT', 'PLATFORM_REVENUE', 'PLATFORM_FLOAT', 'CASH_CLEARING', 'DRIVER_ADVANCE', 'RIDER_RECEIVABLE', 'CREDIT_GRANT');

-- CreateEnum
CREATE TYPE "LedgerDirection" AS ENUM ('DEBIT', 'CREDIT');

-- CreateTable
CREATE TABLE "LedgerWallet" (
    "id" TEXT NOT NULL,
    "ownerType" "LedgerOwnerType" NOT NULL,
    "ownerId" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'DZD',
    "tier" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LedgerWallet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LedgerAccount" (
    "id" TEXT NOT NULL,
    "walletId" TEXT NOT NULL,
    "kind" "LedgerAccountKind" NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'DZD',
    "balance" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LedgerAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LedgerTxn" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "refType" TEXT,
    "refId" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'DZD',
    "note" TEXT,
    "createdBy" TEXT,
    "postedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LedgerTxn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LedgerEntry" (
    "id" SERIAL NOT NULL,
    "txnId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "direction" "LedgerDirection" NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "balanceAfter" DECIMAL(14,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'DZD',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LedgerEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LedgerWallet_ownerType_ownerId_idx" ON "LedgerWallet"("ownerType", "ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "LedgerWallet_ownerType_ownerId_currency_key" ON "LedgerWallet"("ownerType", "ownerId", "currency");

-- CreateIndex
CREATE INDEX "LedgerAccount_kind_idx" ON "LedgerAccount"("kind");

-- CreateIndex
CREATE UNIQUE INDEX "LedgerAccount_walletId_kind_key" ON "LedgerAccount"("walletId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "LedgerTxn_idempotencyKey_key" ON "LedgerTxn"("idempotencyKey");

-- CreateIndex
CREATE INDEX "LedgerTxn_type_postedAt_idx" ON "LedgerTxn"("type", "postedAt");

-- CreateIndex
CREATE INDEX "LedgerTxn_refType_refId_idx" ON "LedgerTxn"("refType", "refId");

-- CreateIndex
CREATE INDEX "LedgerEntry_accountId_createdAt_idx" ON "LedgerEntry"("accountId", "createdAt");

-- CreateIndex
CREATE INDEX "LedgerEntry_txnId_idx" ON "LedgerEntry"("txnId");

-- AddForeignKey
ALTER TABLE "LedgerAccount" ADD CONSTRAINT "LedgerAccount_walletId_fkey" FOREIGN KEY ("walletId") REFERENCES "LedgerWallet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_txnId_fkey" FOREIGN KEY ("txnId") REFERENCES "LedgerTxn"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- =============================================================================
-- Database-level money guarantees (beyond the Prisma datamodel)
-- =============================================================================
-- 1. entries must have a positive amount
-- 2. every ledger transaction must balance per currency (DEFERRED → checked at
--    COMMIT, so a posting can be written in several statements)
-- 3. a transaction must have at least one entry
-- 4. entry currency must match the transaction and the account currency
-- 5. transactions and entries are append-only
-- 6. existing Wallet.balance values are backfilled as opening balances
-- =============================================================================

-- ─── 1. positive amounts ───────────────────────────────────────────────────
ALTER TABLE "LedgerEntry"
    ADD CONSTRAINT "LedgerEntry_amount_positive" CHECK ("amount" > 0);

-- ─── 2. balanced transactions (deferred to COMMIT) ─────────────────────────
CREATE OR REPLACE FUNCTION "ledger_assert_balanced"() RETURNS TRIGGER AS $$
DECLARE
    v_txn TEXT := COALESCE(NEW."txnId", OLD."txnId");
    v_bad INTEGER;
BEGIN
    SELECT count(*) INTO v_bad FROM (
        SELECT e."txnId"
          FROM "LedgerEntry" e
         WHERE e."txnId" = v_txn
         GROUP BY e."txnId"
        HAVING SUM(CASE WHEN e."direction" = 'DEBIT' THEN e."amount" ELSE -e."amount" END) <> 0
    ) t;

    IF v_bad > 0 THEN
        RAISE EXCEPTION 'ledger transaction % is unbalanced: debits must equal credits', v_txn
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER "LedgerEntry_balanced"
    AFTER INSERT OR UPDATE OR DELETE ON "LedgerEntry"
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION "ledger_assert_balanced"();

-- ─── 3. a transaction must have entries ────────────────────────────────────
CREATE OR REPLACE FUNCTION "ledger_assert_has_entries"() RETURNS TRIGGER AS $$
DECLARE
    v_count INTEGER;
BEGIN
    SELECT count(*) INTO v_count FROM "LedgerEntry" WHERE "txnId" = NEW."id";
    IF v_count = 0 THEN
        RAISE EXCEPTION 'ledger transaction % has no entries', NEW."id"
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER "LedgerTxn_has_entries"
    AFTER INSERT ON "LedgerTxn"
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION "ledger_assert_has_entries"();

-- ─── 4. currency consistency ───────────────────────────────────────────────
CREATE OR REPLACE FUNCTION "ledger_assert_currency"() RETURNS TRIGGER AS $$
DECLARE
    v_txn_currency    TEXT;
    v_account_currency TEXT;
BEGIN
    SELECT "currency" INTO v_txn_currency FROM "LedgerTxn" WHERE "id" = NEW."txnId";
    SELECT "currency" INTO v_account_currency FROM "LedgerAccount" WHERE "id" = NEW."accountId";

    IF v_txn_currency IS DISTINCT FROM NEW."currency"
       OR v_account_currency IS DISTINCT FROM NEW."currency" THEN
        RAISE EXCEPTION 'ledger entry currency mismatch: entry %, txn %, account %',
            NEW."currency", v_txn_currency, v_account_currency
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "LedgerEntry_currency_guard"
    BEFORE INSERT OR UPDATE ON "LedgerEntry"
    FOR EACH ROW EXECUTE FUNCTION "ledger_assert_currency"();

-- ─── 5. append-only transactions and entries ───────────────────────────────
CREATE OR REPLACE FUNCTION "ledger_append_only"() RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Table "%" is append-only: % is not permitted', TG_TABLE_NAME, TG_OP
        USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "LedgerEntry_immutable"
    BEFORE UPDATE OR DELETE ON "LedgerEntry"
    FOR EACH ROW EXECUTE FUNCTION "ledger_append_only"();

CREATE TRIGGER "LedgerEntry_immutable_truncate"
    BEFORE TRUNCATE ON "LedgerEntry"
    FOR EACH STATEMENT EXECUTE FUNCTION "ledger_append_only"();

CREATE TRIGGER "LedgerTxn_immutable"
    BEFORE UPDATE OR DELETE ON "LedgerTxn"
    FOR EACH ROW EXECUTE FUNCTION "ledger_append_only"();

CREATE TRIGGER "LedgerTxn_immutable_truncate"
    BEFORE TRUNCATE ON "LedgerTxn"
    FOR EACH STATEMENT EXECUTE FUNCTION "ledger_append_only"();

-- ─── 6. currency default: the platform is Algeria-first (DZD) ──────────────
-- 'USD' was a placeholder default; the product only ever settles in DZD.
ALTER TABLE "Wallet"  ALTER COLUMN "currency" SET DEFAULT 'DZD';
ALTER TABLE "Payment" ALTER COLUMN "currency" SET DEFAULT 'DZD';
UPDATE "Wallet"  SET "currency" = 'DZD' WHERE "currency" = 'USD';
UPDATE "Payment" SET "currency" = 'DZD' WHERE "currency" = 'USD';

-- ─── 7. opening balances backfill (idempotent) ─────────────────────────────
-- Every pre-existing Wallet.balance becomes an OPENING_BALANCE transaction:
--   DR platform float  /  CR user wallet
-- The script is safe to re-run: it skips wallets whose idempotency key was
-- already used.
DO $$
DECLARE
    w                 RECORD;
    v_wallet_id       TEXT;
    v_account_id      TEXT;
    v_txn_id          TEXT;
    v_platform_wallet TEXT;
    v_platform_acct   TEXT;
    v_amount          NUMERIC;
    v_total           NUMERIC := 0;
BEGIN
    SELECT "id" INTO v_platform_wallet
      FROM "LedgerWallet"
     WHERE "ownerType" = 'PLATFORM' AND "ownerId" = 'platform' AND "currency" = 'DZD';

    IF v_platform_wallet IS NULL THEN
        v_platform_wallet := 'ledger-platform-dzd';
        INSERT INTO "LedgerWallet" ("id", "ownerType", "ownerId", "currency", "tier", "status", "createdAt", "updatedAt")
        VALUES (v_platform_wallet, 'PLATFORM', 'platform', 'DZD', 0, 'active', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
    END IF;

    SELECT "id" INTO v_platform_acct
      FROM "LedgerAccount"
     WHERE "walletId" = v_platform_wallet AND "kind" = 'PLATFORM_FLOAT';

    IF v_platform_acct IS NULL THEN
        v_platform_acct := 'ledger-platform-float-dzd';
        INSERT INTO "LedgerAccount" ("id", "walletId", "kind", "currency", "balance", "version", "createdAt", "updatedAt")
        VALUES (v_platform_acct, v_platform_wallet, 'PLATFORM_FLOAT', 'DZD', 0, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
    END IF;

    FOR w IN
        SELECT "id", "userId", COALESCE("balance", 0) AS "balance"
          FROM "Wallet"
         ORDER BY "id" ASC
    LOOP
        v_amount := w."balance";
        CONTINUE WHEN v_amount = 0;

        IF EXISTS (SELECT 1 FROM "LedgerTxn" WHERE "idempotencyKey" = 'opening-balance:wallet:' || w."id") THEN
            CONTINUE;
        END IF;

        SELECT "id" INTO v_wallet_id
          FROM "LedgerWallet"
         WHERE "ownerType" = 'USER' AND "ownerId" = w."userId" AND "currency" = 'DZD';

        IF v_wallet_id IS NULL THEN
            v_wallet_id := 'ledger-user-' || w."userId";
            INSERT INTO "LedgerWallet" ("id", "ownerType", "ownerId", "currency", "tier", "status", "createdAt", "updatedAt")
            VALUES (v_wallet_id, 'USER', w."userId", 'DZD', 0, 'active', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
        END IF;

        SELECT "id" INTO v_account_id
          FROM "LedgerAccount"
         WHERE "walletId" = v_wallet_id AND "kind" = 'USER_WALLET';

        IF v_account_id IS NULL THEN
            v_account_id := 'ledger-account-' || w."id";
            INSERT INTO "LedgerAccount" ("id", "walletId", "kind", "currency", "balance", "version", "createdAt", "updatedAt")
            VALUES (v_account_id, v_wallet_id, 'USER_WALLET', 'DZD', 0, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
        END IF;

        v_txn_id := 'ledger-txn-opening-' || w."id";
        INSERT INTO "LedgerTxn" ("id", "type", "refType", "refId", "idempotencyKey", "currency", "note", "createdBy", "postedAt")
        VALUES (v_txn_id, 'OPENING_BALANCE', 'Wallet', w."id",
                'opening-balance:wallet:' || w."id", 'DZD',
                'Backfilled from Wallet.balance at ledger migration', NULL, CURRENT_TIMESTAMP);

        INSERT INTO "LedgerEntry" ("txnId", "accountId", "direction", "amount", "balanceAfter", "currency", "createdAt")
        VALUES
            (v_txn_id, v_platform_acct, 'DEBIT',  v_amount, v_total + v_amount, 'DZD', CURRENT_TIMESTAMP),
            (v_txn_id, v_account_id, 'CREDIT', v_amount, v_amount,            'DZD', CURRENT_TIMESTAMP);

        UPDATE "LedgerAccount" SET "balance" = "balance" + v_amount, "version" = "version" + 1, "updatedAt" = CURRENT_TIMESTAMP
         WHERE "id" = v_account_id;
        UPDATE "LedgerAccount" SET "balance" = "balance" + v_amount, "version" = "version" + 1, "updatedAt" = CURRENT_TIMESTAMP
         WHERE "id" = v_platform_acct;

        v_total := v_total + v_amount;
    END LOOP;
END
$$;
