-- =============================================================================
-- 20261214000000_audit_hash_chain — immutable, tamper-evident admin audit trail
-- =============================================================================
-- Backlog item: P0-2 (TRU-05, TRU-28).
--
-- Goal: an admin audit row can never be edited or deleted (DB level), and any
-- out-of-band tampering is detectable by recomputing the hash chain.
--
-- Design note (deviation from the backlog sketch, deliberate):
-- The backlog proposed `prevHash`/`hash` COLUMNS on "AuditLog". We instead keep
-- the chain in a sibling table `audit_log_chain` so that:
--   * the Prisma datamodel stays untouched (no drift, no client-side "required
--     field" breakage on the 28 existing `prisma.auditLog.create` call sites),
--   * the chain metadata can be protected by its own append-only trigger,
--   * existing rows can be back-filled in creation order at migration time.
-- The security properties are identical: AuditLog rows are append-only, and
-- every row is linked to the next by SHA-256 over a canonical payload.
--
-- Hash algorithm: SHA-256 when the `pgcrypto` extension can be installed,
-- otherwise MD5 (still detects tampering; recorded in audit_chain_head so the
-- verifier always uses the same algorithm the chain was written with).
-- =============================================================================

-- ─── pgcrypto (optional, preferred) ─────────────────────────────────────────
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pgcrypto') THEN
    EXECUTE 'CREATE EXTENSION IF NOT EXISTS pgcrypto';
  END IF;
END
$$;

-- ─── Chain head (single row) ────────────────────────────────────────────────
-- The chain lives in its own PostgreSQL schema ("audit") on purpose: Prisma
-- manages the "public" schema only, so the chain tables are invisible to
-- `prisma migrate dev` and can never be dropped as "drift" by a future
-- migration. Cross-schema FK to public."AuditLog" keeps referential integrity.
CREATE SCHEMA IF NOT EXISTS "audit";

-- last_seq / last_hash are the tail of the chain; the row lock on this table
-- serialises concurrent audit inserts so the chain order is total and stable.
CREATE TABLE IF NOT EXISTS "audit"."audit_chain_head" (
    "id"        INTEGER PRIMARY KEY DEFAULT 1,
    "last_seq"  BIGINT  NOT NULL DEFAULT 0,
    "last_hash" TEXT    NOT NULL DEFAULT '',
    "algorithm" TEXT    NOT NULL DEFAULT 'sha256',
    CONSTRAINT "audit_chain_head_singleton" CHECK ("id" = 1),
    CONSTRAINT "audit_chain_head_algorithm" CHECK ("algorithm" IN ('sha256', 'md5'))
);

INSERT INTO "audit"."audit_chain_head" ("id", "last_seq", "last_hash", "algorithm")
VALUES (
    1,
    0,
    '',
    CASE
        WHEN EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pgcrypto') THEN 'sha256'
        ELSE 'md5'
    END
)
ON CONFLICT ("id") DO NOTHING;

-- ─── Chain rows (one per audit row, append-only) ────────────────────────────
CREATE TABLE IF NOT EXISTS "audit"."audit_log_chain" (
    "seq"          BIGINT PRIMARY KEY,
    "audit_log_id" TEXT   NOT NULL,
    "prev_hash"    TEXT   NOT NULL,
    "hash"         TEXT   NOT NULL,
    "created_at"   TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_log_chain_audit_log_id_key" UNIQUE ("audit_log_id"),
    CONSTRAINT "audit_log_chain_audit_log_id_fkey" FOREIGN KEY ("audit_log_id")
        REFERENCES "public"."AuditLog" ("id") ON DELETE RESTRICT ON UPDATE RESTRICT
);

CREATE INDEX IF NOT EXISTS "audit_log_chain_created_at_idx" ON "audit"."audit_log_chain" ("created_at");


-- ─── Canonical payload ──────────────────────────────────────────────────────
-- Length-prefixed fields so no separator collision can forge an equal payload.
-- The SAME function is used by the writer trigger and by the verifier, so the
-- two can never drift.
CREATE OR REPLACE FUNCTION "audit"."audit_payload"(
    p_id          TEXT,
    p_admin_id    TEXT,
    p_action      TEXT,
    p_resource    TEXT,
    p_resource_id TEXT,
    p_changes     TEXT,
    p_ip_address  TEXT,
    p_created_at  TEXT
) RETURNS TEXT AS $$
    SELECT
        length(COALESCE(p_id, ''))::TEXT || ':' || COALESCE(p_id, '') ||
        length(COALESCE(p_admin_id, ''))::TEXT || ':' || COALESCE(p_admin_id, '') ||
        length(COALESCE(p_action, ''))::TEXT || ':' || COALESCE(p_action, '') ||
        length(COALESCE(p_resource, ''))::TEXT || ':' || COALESCE(p_resource, '') ||
        length(COALESCE(p_resource_id, ''))::TEXT || ':' || COALESCE(p_resource_id, '') ||
        length(COALESCE(p_changes, ''))::TEXT || ':' || COALESCE(p_changes, '') ||
        length(COALESCE(p_ip_address, ''))::TEXT || ':' || COALESCE(p_ip_address, '') ||
        length(COALESCE(p_created_at, ''))::TEXT || ':' || COALESCE(p_created_at, '');
$$ LANGUAGE SQL IMMUTABLE;

-- ─── Hash function ──────────────────────────────────────────────────────────
-- Dynamic SQL so the function can be created even when pgcrypto is absent.
CREATE OR REPLACE FUNCTION "audit"."audit_hash"(p_prev TEXT, p_payload TEXT) RETURNS TEXT AS $$
DECLARE
    v_algorithm TEXT;
    v_hash      TEXT;
BEGIN
    SELECT "algorithm" INTO v_algorithm FROM "audit"."audit_chain_head" WHERE "id" = 1;
    IF v_algorithm = 'sha256' AND EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pgcrypto') THEN
        EXECUTE 'SELECT encode(digest($1 || $2, ''sha256''), ''hex'')'
            INTO v_hash USING COALESCE(p_prev, ''), COALESCE(p_payload, '');
        RETURN v_hash;
    END IF;
    RETURN md5(COALESCE(p_prev, '') || COALESCE(p_payload, ''));
END;
$$ LANGUAGE plpgsql STABLE;

-- ─── Append-only guard ──────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION "audit"."audit_append_only"() RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Table "%" is append-only: % is not permitted', TG_TABLE_NAME, TG_OP
        USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;

-- ─── Writer trigger ─────────────────────────────────────────────────────────
-- AFTER INSERT so every field (including DB defaults) is final. The head row
-- lock serialises concurrent inserts and defines the canonical chain order.
CREATE OR REPLACE FUNCTION "audit"."audit_log_chain_append"() RETURNS TRIGGER AS $$
DECLARE
    v_prev    TEXT;
    v_seq     BIGINT;
    v_hash    TEXT;
    v_payload TEXT;
BEGIN
    SELECT "last_hash" INTO v_prev FROM "audit"."audit_chain_head" WHERE "id" = 1 FOR UPDATE;

    UPDATE "audit"."audit_chain_head" SET "last_seq" = "last_seq" + 1 WHERE "id" = 1
        RETURNING "last_seq" INTO v_seq;

    v_payload := "audit"."audit_payload"(
        NEW."id",
        NEW."adminId",
        NEW."action",
        NEW."resource",
        NEW."resourceId",
        CASE WHEN NEW."changes" IS NULL THEN '' ELSE NEW."changes"::TEXT END,
        NEW."ipAddress",
        to_char(NEW."createdAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS')
    );

    v_hash := "audit"."audit_hash"(v_prev, v_payload);

    INSERT INTO "audit"."audit_log_chain" ("seq", "audit_log_id", "prev_hash", "hash")
        VALUES (v_seq, NEW."id", v_prev, v_hash);

    UPDATE "audit"."audit_chain_head" SET "last_hash" = v_hash WHERE "id" = 1;

    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- ─── Back-fill existing audit rows (creation order) ─────────────────────────
DO $$
DECLARE
    r          RECORD;
    v_prev     TEXT := '';
    v_seq      BIGINT := 0;
    v_hash     TEXT;
    v_payload  TEXT;
BEGIN
    FOR r IN
        SELECT "id", "adminId", "action", "resource", "resourceId", "changes", "ipAddress", "createdAt"
        FROM "public"."AuditLog"
        ORDER BY "createdAt" ASC, "id" ASC
    LOOP
        v_seq := v_seq + 1;
        v_payload := "audit"."audit_payload"(
            r."id",
            r."adminId",
            r."action",
            r."resource",
            r."resourceId",
            CASE WHEN r."changes" IS NULL THEN '' ELSE r."changes"::TEXT END,
            r."ipAddress",
            to_char(r."createdAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS')
        );
        v_hash := "audit"."audit_hash"(v_prev, v_payload);
        INSERT INTO "audit"."audit_log_chain" ("seq", "audit_log_id", "prev_hash", "hash")
            VALUES (v_seq, r."id", v_prev, v_hash);
        v_prev := v_hash;
    END LOOP;

    UPDATE "audit"."audit_chain_head"
    SET "last_seq" = v_seq, "last_hash" = v_prev
    WHERE "id" = 1;
END
$$;

-- ─── Triggers ───────────────────────────────────────────────────────────────
DROP TRIGGER IF EXISTS "audit_log_chain_append" ON "public"."AuditLog";
CREATE TRIGGER "audit_log_chain_append"
    AFTER INSERT ON "public"."AuditLog"
    FOR EACH ROW EXECUTE FUNCTION "audit"."audit_log_chain_append"();

DROP TRIGGER IF EXISTS "audit_log_immutable" ON "public"."AuditLog";
CREATE TRIGGER "audit_log_immutable"
    BEFORE UPDATE OR DELETE ON "public"."AuditLog"
    FOR EACH ROW EXECUTE FUNCTION "audit"."audit_append_only"();

DROP TRIGGER IF EXISTS "audit_log_immutable_truncate" ON "public"."AuditLog";
CREATE TRIGGER "audit_log_immutable_truncate"
    BEFORE TRUNCATE ON "public"."AuditLog"
    FOR EACH STATEMENT EXECUTE FUNCTION "audit"."audit_append_only"();

DROP TRIGGER IF EXISTS "audit_log_chain_immutable" ON "audit"."audit_log_chain";
CREATE TRIGGER "audit_log_chain_immutable"
    BEFORE UPDATE OR DELETE ON "audit"."audit_log_chain"
    FOR EACH ROW EXECUTE FUNCTION "audit"."audit_append_only"();

DROP TRIGGER IF EXISTS "audit_log_chain_immutable_truncate" ON "audit"."audit_log_chain";
CREATE TRIGGER "audit_log_chain_immutable_truncate"
    BEFORE TRUNCATE ON "audit"."audit_log_chain"
    FOR EACH STATEMENT EXECUTE FUNCTION "audit"."audit_append_only"();
