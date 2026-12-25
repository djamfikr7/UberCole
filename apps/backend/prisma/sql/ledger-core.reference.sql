-- =============================================================================
-- ledger-core.reference.sql — append-only double-entry money core
-- =============================================================================
-- Reference DDL transplanted from the research harness
-- (Cuxi/Yassir/harness/schema.sql §Money) for UberCole's wallet replacement.
--
-- STATUS: reference only. NOT wired into Prisma migrations yet.
-- It is deliberately schema-agnostic: run it inside a scratch schema to review,
-- then generate a Prisma migration from it when the money workstream starts.
--
-- Why replace the current model:
--   UberCole stores a single `Wallet.balance` and rewrites it from many routes
--   (admin, fleet, settlement, wallet, cancellation), each also writing a
--   `WalletTransaction.balanceAfter` snapshot. That is a mutable balance with an
--   audit trail, not a ledger: concurrent writers can lose updates, a failed
--   transaction can leave a snapshot that never happened, and there is no way to
--   prove that money is conserved.
--
-- What this adds:
--   * one `wallets` row per owner (user / merchant / driver / agent / org)
--   * N `wallet_accounts` per wallet by account kind (user_wallet,
--     merchant_payable, driver_payable, platform_revenue, cash_clearing, ...)
--   * `ledger_txns` = one business event, with a UNIQUE idempotency key
--   * `ledger_entries` = the postings, append-only, with a DEFERRED constraint
--     trigger that rejects any transaction that does not balance per currency
--
-- Migration shape (not part of this file):
--   1. create the tables below in a new migration
--   2. backfill each existing Wallet.balance as an opening `ledger_txn`
--      (`type = 'opening_balance'`) with a debit/credit pair
--   3. keep Wallet/balance as a *derived cache* (trigger or job) until every
--      read path is migrated, then drop the column in a later release
--   4. all writes go through one LedgerService; routes stop touching balances
-- =============================================================================

CREATE TYPE ledger_direction AS ENUM ('debit', 'credit');

CREATE TYPE account_kind AS ENUM (
  'user_wallet',
  'driver_payable',
  'merchant_payable',
  'agent_float',
  'platform_revenue',
  'psp_clearing',
  'cash_clearing',
  'rider_receivable',
  'credit_grant'
);

CREATE TABLE wallets (
  id         text PRIMARY KEY,
  owner_type text NOT NULL,                       -- user | merchant | driver | agent | org
  owner_id   text NOT NULL,
  currency   char(3) NOT NULL,
  tier       smallint NOT NULL DEFAULT 0,
  status     text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_type, owner_id, currency)
);

CREATE TABLE wallet_accounts (
  id            text PRIMARY KEY,
  wallet_id     text REFERENCES wallets(id) ON DELETE CASCADE,
  kind          account_kind NOT NULL,
  currency      char(3) NOT NULL,
  balance_minor bigint NOT NULL DEFAULT 0,
  version       bigint NOT NULL DEFAULT 0        -- optimistic locking
);

CREATE TABLE ledger_txns (
  id              text PRIMARY KEY,
  type            text NOT NULL,                  -- ride_payment | topup | payout | refund | opening_balance
  ref_type        text,
  ref_id          text,
  idempotency_key text UNIQUE,                    -- replay-safe money writes
  posted_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ledger_entries (
  id                  bigserial PRIMARY KEY,
  txn_id              text NOT NULL REFERENCES ledger_txns(id) ON DELETE RESTRICT,
  account_id          text NOT NULL REFERENCES wallet_accounts(id),
  direction           ledger_direction NOT NULL,
  amount_minor        bigint NOT NULL CHECK (amount_minor > 0),
  balance_after_minor bigint NOT NULL,
  currency            char(3) NOT NULL,
  created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ledger_entries_account_idx ON ledger_entries(account_id, created_at DESC);
CREATE INDEX ledger_entries_txn_idx ON ledger_entries(txn_id);

-- Invariant: every transaction must balance per currency. Deferred so a
-- multi-row posting is validated at COMMIT, not per row.
CREATE OR REPLACE FUNCTION assert_ledger_balanced() RETURNS trigger AS $$
DECLARE
  bad integer;
BEGIN
  SELECT count(*) INTO bad FROM (
    SELECT txn_id, currency,
           sum(CASE WHEN direction = 'debit' THEN amount_minor ELSE -amount_minor END) AS imbalance
    FROM ledger_entries
    WHERE txn_id = COALESCE(NEW.txn_id, OLD.txn_id)
    GROUP BY txn_id, currency
    HAVING sum(CASE WHEN direction = 'debit' THEN amount_minor ELSE -amount_minor END) <> 0
  ) t;
  IF bad > 0 THEN
    RAISE EXCEPTION 'ledger transaction % is unbalanced', COALESCE(NEW.txn_id, OLD.txn_id);
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER ledger_entries_balanced
  AFTER INSERT OR UPDATE OR DELETE ON ledger_entries
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION assert_ledger_balanced();

-- Cash model note (why `cash_clearing` exists): in a cash-first market the
-- courier holds the customer's money before remitting the platform share. The
-- wallet must therefore distinguish cash held, owed and cleared — three facets
-- UberCole currently collapses into one `balance`.
