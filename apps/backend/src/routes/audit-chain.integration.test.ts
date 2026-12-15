/**
 * audit-chain.integration.test.ts — database-level guarantees of the immutable
 * admin audit trail (backlog P0-2).
 *
 * Requires a migrated PostgreSQL database:
 *   TEST_DATABASE_URL=postgresql://ubercole:ubercole@localhost:5432/ubercole_test
 *   npx prisma migrate deploy --schema apps/backend/prisma/schema.prisma
 *
 * These rows are append-only by design, so the test never deletes them: it
 * works with a baseline count and restores any tamper it introduces.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { verifyAuditChain } from '../services/audit-chain.service.js';

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.TEST_DATABASE_URL || 'postgresql://ubercole:ubercole@localhost:5432/ubercole_test' } },
} as any);

const suffix = `chain-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
const ids = {
  a: `audit-${suffix}-a`,
  b: `audit-${suffix}-b`,
  c: `audit-${suffix}-c`,
};

async function chainRowCount(): Promise<number> {
  const rows = await prisma.$queryRawUnsafe<Array<{ count: string }>>(
    'SELECT count(*)::text AS "count" FROM "audit"."audit_log_chain"',
  );
  return Number(rows[0]?.count ?? '0');
}

beforeAll(async () => {
  await prisma.auditLog.create({
    data: { id: ids.a, adminId: 'admin-chain-test', action: 'CHAIN_TEST_A', resource: 'AuditChain', resourceId: suffix },
  });
  await prisma.auditLog.create({
    data: { id: ids.b, adminId: 'admin-chain-test', action: 'CHAIN_TEST_B', resource: 'AuditChain', resourceId: suffix, changes: { amount: 100 } },
  });
  await prisma.auditLog.create({
    data: { id: ids.c, adminId: 'admin-chain-test', action: 'CHAIN_TEST_C', resource: 'AuditChain', resourceId: suffix },
  });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('immutable audit chain (P0-2)', () => {
  it('chains every new audit row', async () => {
    const rows = await prisma.$queryRawUnsafe<Array<{ auditLogId: string; prevHash: string; hash: string }>>(
      'SELECT "audit_log_id" AS "auditLogId", "prev_hash" AS "prevHash", "hash" AS "hash" FROM "audit"."audit_log_chain" WHERE "audit_log_id" IN ($1, $2, $3) ORDER BY "seq"',
      ids.a,
      ids.b,
      ids.c,
    );
    expect(rows).toHaveLength(3);
    // The chain may already contain rows from earlier runs (the trail is
    // append-only), so only the links between these three rows are asserted.
    expect(rows[0]!.hash).toHaveLength(64); // sha256 hex
    expect(rows[1]!.prevHash).toBe(rows[0]!.hash);
    expect(rows[2]!.prevHash).toBe(rows[1]!.hash);
  });

  it('reports an intact chain', async () => {
    const result = await verifyAuditChain(prisma);
    expect(result.ok).toBe(true);
    expect(result.breaks).toHaveLength(0);
    expect(result.algorithm).toBe('sha256');
    expect(result.checked).toBeGreaterThanOrEqual(3);
  });

  it('rejects UPDATE on an audit row at the database level', async () => {
    await expect(
      prisma.auditLog.update({ where: { id: ids.a }, data: { action: 'TAMPERED' } }),
    ).rejects.toThrow(/append-only/i);
  });

  it('rejects DELETE on an audit row at the database level', async () => {
    await expect(prisma.auditLog.delete({ where: { id: ids.a } })).rejects.toThrow(/append-only/i);
  });

  it('rejects TRUNCATE on the audit table at the database level', async () => {
    // PostgreSQL refuses to truncate a table referenced by a foreign key
    // (audit_log_chain → AuditLog); the BEFORE TRUNCATE trigger is the
    // second line of defence for tables without such a reference.
    await expect(prisma.$executeRawUnsafe('TRUNCATE TABLE "AuditLog"')).rejects.toThrow();

    await expect(prisma.$executeRawUnsafe('TRUNCATE TABLE "audit"."audit_log_chain"')).rejects.toThrow(/append-only/i);
  });

  it('detects an out-of-band tamper and reports the break point', async () => {
    const before = await verifyAuditChain(prisma);
    expect(before.ok).toBe(true);

    // Simulate an attacker with direct DB access: disable the guard, edit the
    // row, re-enable the guard. The chain must report the break.
    await prisma.$executeRawUnsafe('ALTER TABLE "AuditLog" DISABLE TRIGGER "audit_log_immutable"');
    try {
      await prisma.$executeRawUnsafe(
        'UPDATE "AuditLog" SET "action" = \'TAMPERED\' WHERE "id" = $1',
        ids.b,
      );
    } finally {
      await prisma.$executeRawUnsafe('ALTER TABLE "AuditLog" ENABLE TRIGGER "audit_log_immutable"');
    }

    const tampered = await verifyAuditChain(prisma);
    expect(tampered.ok).toBe(false);
    const breakPoint = tampered.breaks.find((b) => b.auditLogId === ids.b);
    expect(breakPoint).toBeDefined();
    expect(breakPoint!.kind).toBe('HASH_MISMATCH');

    // Restore the original value: the chain becomes valid again (the stored
    // hash was always computed over the original payload).
    await prisma.$executeRawUnsafe('ALTER TABLE "AuditLog" DISABLE TRIGGER "audit_log_immutable"');
    try {
      await prisma.$executeRawUnsafe(
        'UPDATE "AuditLog" SET "action" = \'CHAIN_TEST_B\' WHERE "id" = $1',
        ids.b,
      );
    } finally {
      await prisma.$executeRawUnsafe('ALTER TABLE "AuditLog" ENABLE TRIGGER "audit_log_immutable"');
    }

    const restored = await verifyAuditChain(prisma);
    expect(restored.ok).toBe(true);
  });

  it('keeps one chain row per audit row', async () => {
    const chainRows = await chainRowCount();
    const audits = await prisma.auditLog.count();
    expect(chainRows).toBe(audits);
  });
});
