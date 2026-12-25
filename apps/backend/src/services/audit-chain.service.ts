/**
 * audit-chain.service.ts — verification of the immutable admin audit trail.
 *
 * The chain itself is written by PostgreSQL (see
 * `prisma/migrations/20261214000000_audit_hash_chain/migration.sql`):
 *   * every INSERT into "AuditLog" appends a row to `audit_log_chain`,
 *   * `audit_log_chain.seq` is allocated under a row lock on
 *     `audit_chain_head`, so the chain order is total and stable,
 *   * `hash = H(prev_hash + canonical_payload)` where the canonical payload is
 *     produced by the SQL function `audit_payload(...)` — the SAME function
 *     used by the writer trigger, so the two can never drift.
 *
 * This service re-derives the hashes in Node and reports the first break.
 * It is read-only: verification never mutates the chain.
 *
 * Detected tamper classes:
 *   - edited audit row      → payload changes → hash mismatch
 *   - deleted audit row     → FK RESTRICT + orphan/gap detection
 *   - edited chain row      → append-only trigger (DB) + hash/link mismatch
 *   - inserted fake chain   → seq gap / link mismatch
 *   - truncated tail        → head (last_seq/last_hash) mismatch
 */

import { createHash } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';

export type AuditHashAlgorithm = 'sha256' | 'md5';

export interface ChainRow {
  seq: string;
  auditLogId: string;
  prevHash: string;
  hash: string;
  payload: string;
}

export interface ChainHead {
  lastSeq: string;
  lastHash: string;
  algorithm: AuditHashAlgorithm;
}

export type ChainBreakKind =
  | 'SEQ_GAP'
  | 'PREV_HASH_MISMATCH'
  | 'HASH_MISMATCH'
  | 'ORPHAN_AUDIT_ROW'
  | 'HEAD_MISMATCH';

export interface ChainBreak {
  kind: ChainBreakKind;
  seq?: string;
  auditLogId?: string;
  detail: string;
}

export interface ChainVerification {
  ok: boolean;
  algorithm: AuditHashAlgorithm;
  checked: number;
  auditRows: number;
  breaks: ChainBreak[];
  head: { lastSeq: string; lastHash: string } | null;
}

/** Hash a chain link. `prevHash` of the first row is the empty string. */
export function computeChainHash(
  algorithm: AuditHashAlgorithm,
  prevHash: string,
  payload: string,
): string {
  const input = `${prevHash ?? ''}${payload ?? ''}`;
  return algorithm === 'md5'
    ? createHash('md5').update(input, 'utf8').digest('hex')
    : createHash('sha256').update(input, 'utf8').digest('hex');
}

/**
 * Pure verification of an ordered chain. Exported separately from the DB
 * access so it can be unit-tested without a database.
 */
export function verifyChainRows(
  rows: ChainRow[],
  algorithm: AuditHashAlgorithm,
  head?: ChainHead | null,
): { ok: boolean; checked: number; breaks: ChainBreak[] } {
  const breaks: ChainBreak[] = [];
  let expectedSeq = 1n;
  let previousHash = '';

  for (const row of rows) {
    const seq = BigInt(row.seq);

    if (seq !== expectedSeq) {
      breaks.push({
        kind: 'SEQ_GAP',
        seq: row.seq,
        auditLogId: row.auditLogId,
        detail: `expected seq ${expectedSeq} but found ${row.seq} (a chain row is missing)`,
      });
      expectedSeq = seq;
    }

    if (row.prevHash !== previousHash) {
      breaks.push({
        kind: 'PREV_HASH_MISMATCH',
        seq: row.seq,
        auditLogId: row.auditLogId,
        detail: 'row does not link to the previous row hash',
      });
    }

    const recomputed = computeChainHash(algorithm, row.prevHash, row.payload);
    if (recomputed !== row.hash) {
      breaks.push({
        kind: 'HASH_MISMATCH',
        seq: row.seq,
        auditLogId: row.auditLogId,
        detail: 'stored hash does not match the recomputed hash — the audit row or chain row was modified',
      });
    }

    previousHash = row.hash;
    expectedSeq += 1n;
  }

  if (head) {
    const lastSeq = rows.length ? rows[rows.length - 1]!.seq : '0';
    const lastHash = rows.length ? rows[rows.length - 1]!.hash : '';
    if (head.lastSeq !== lastSeq || head.lastHash !== lastHash) {
      breaks.push({
        kind: 'HEAD_MISMATCH',
        detail: `chain head points at seq ${head.lastSeq} but the last chain row is seq ${lastSeq}`,
      });
    }
  }

  return { ok: breaks.length === 0, checked: rows.length, breaks };
}

const CHAIN_ROWS_QUERY = `
  SELECT c."seq"::text          AS "seq",
         c."audit_log_id"       AS "auditLogId",
         c."prev_hash"          AS "prevHash",
         c."hash"               AS "hash",
         "audit"."audit_payload"(
           a."id",
           a."adminId",
           a."action",
           a."resource",
           a."resourceId",
           CASE WHEN a."changes" IS NULL THEN '' ELSE a."changes"::text END,
           a."ipAddress",
           to_char(a."createdAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS')
         )                       AS "payload"
    FROM "audit"."audit_log_chain" c
    JOIN "public"."AuditLog" a ON a."id" = c."audit_log_id"
   ORDER BY c."seq" ASC`;

const HEAD_QUERY = `
  SELECT "last_seq"::text AS "lastSeq",
         "last_hash"      AS "lastHash",
         "algorithm"      AS "algorithm"
    FROM "audit"."audit_chain_head"
   WHERE "id" = 1`;

const ORPHAN_QUERY = `
  SELECT a."id" AS "id"
    FROM "public"."AuditLog" a
    LEFT JOIN "audit"."audit_log_chain" c ON c."audit_log_id" = a."id"
   WHERE c."audit_log_id" IS NULL
   ORDER BY a."createdAt" ASC
   LIMIT 100`;

const AUDIT_COUNT_QUERY = `SELECT count(*)::text AS "count" FROM "public"."AuditLog"`;

/**
 * Verify the audit chain against the database.
 * Throws when the chain has not been initialised (migration not applied).
 */
export async function verifyAuditChain(prisma: PrismaClient): Promise<ChainVerification> {
  const headRows = await prisma.$queryRawUnsafe<ChainHead[]>(HEAD_QUERY);
  const head = headRows[0];
  if (!head) {
    throw new Error('AUDIT_CHAIN_NOT_INITIALISED: run prisma migrate deploy');
  }
  const algorithm: AuditHashAlgorithm = head.algorithm === 'md5' ? 'md5' : 'sha256';

  const rows = await prisma.$queryRawUnsafe<ChainRow[]>(CHAIN_ROWS_QUERY);
  const orphans = await prisma.$queryRawUnsafe<Array<{ id: string }>>(ORPHAN_QUERY);
  const countRows = await prisma.$queryRawUnsafe<Array<{ count: string }>>(AUDIT_COUNT_QUERY);

  const result = verifyChainRows(rows, algorithm, head);

  const breaks: ChainBreak[] = [...result.breaks];
  for (const orphan of orphans) {
    breaks.push({
      kind: 'ORPHAN_AUDIT_ROW',
      auditLogId: orphan.id,
      detail: 'audit row has no chain entry — it was written outside the chain writer',
    });
  }

  return {
    ok: breaks.length === 0,
    algorithm,
    checked: result.checked,
    auditRows: Number(countRows[0]?.count ?? '0'),
    breaks,
    head: { lastSeq: head.lastSeq, lastHash: head.lastHash },
  };
}
