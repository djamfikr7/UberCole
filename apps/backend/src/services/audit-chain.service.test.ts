/**
 * audit-chain.service.test.ts — unit tests for the pure chain verification.
 *
 * The database-backed behaviour (append-only triggers, tamper detection) is
 * covered by `src/routes/audit-chain.integration.test.ts`, which needs a
 * migrated PostgreSQL instance.
 */

import { describe, it, expect } from 'vitest';
import {
  computeChainHash,
  verifyChainRows,
  type ChainRow,
} from './audit-chain.service.js';

const PAYLOAD_1 = '10:audit-1';
const PAYLOAD_2 = '7:audit-2';

const HASH_1_SHA = 'ed6d88a440db85e36a945a5bfa2dd488c45ae4db53d6b2c4e81a51e8dd39d08a';
const HASH_1_MD5 = '906f0f8bf3d8010a6b9c4e82d6bce4ae';

function row(seq: number, payload: string, prevHash: string, hash: string): ChainRow {
  return {
    seq: String(seq),
    auditLogId: `audit-${seq}`,
    prevHash,
    hash,
    payload,
  };
}

describe('computeChainHash', () => {
  it('matches the known SHA-256 vector', () => {
    expect(computeChainHash('sha256', '', PAYLOAD_1)).toBe(HASH_1_SHA);
  });

  it('matches the known MD5 vector', () => {
    expect(computeChainHash('md5', '', PAYLOAD_1)).toBe(HASH_1_MD5);
  });

  it('is sensitive to the previous hash (chained, not standalone)', () => {
    expect(computeChainHash('sha256', 'abc', PAYLOAD_1)).not.toBe(HASH_1_SHA);
  });
});

describe('verifyChainRows', () => {
  const h1 = computeChainHash('sha256', '', PAYLOAD_1);
  const h2 = computeChainHash('sha256', h1, PAYLOAD_2);

  it('accepts an intact chain', () => {
    const rows = [row(1, PAYLOAD_1, '', h1), row(2, PAYLOAD_2, h1, h2)];
    const result = verifyChainRows(rows, 'sha256', { lastSeq: '2', lastHash: h2, algorithm: 'sha256' });
    expect(result.ok).toBe(true);
    expect(result.checked).toBe(2);
    expect(result.breaks).toHaveLength(0);
  });

  it('detects a modified audit row (payload no longer hashes to the stored hash)', () => {
    const rows = [row(1, PAYLOAD_1, '', h1), row(2, PAYLOAD_2, h1, h2)];
    rows[1]!.payload = '9:tampered';
    const result = verifyChainRows(rows, 'sha256');
    expect(result.ok).toBe(false);
    expect(result.breaks[0]!.kind).toBe('HASH_MISMATCH');
    expect(result.breaks[0]!.seq).toBe('2');
  });

  it('detects a broken link between rows', () => {
    const rows = [row(1, PAYLOAD_1, '', h1), row(2, PAYLOAD_2, 'wrong-prev', h2)];
    const result = verifyChainRows(rows, 'sha256');
    expect(result.ok).toBe(false);
    expect(result.breaks.some((b) => b.kind === 'PREV_HASH_MISMATCH')).toBe(true);
  });

  it('detects a missing chain row (sequence gap)', () => {
    const rows = [row(1, PAYLOAD_1, '', h1), row(3, PAYLOAD_2, h1, h2)];
    const result = verifyChainRows(rows, 'sha256');
    expect(result.ok).toBe(false);
    const gap = result.breaks.find((b) => b.kind === 'SEQ_GAP');
    expect(gap).toBeDefined();
    expect(gap!.detail).toContain('expected seq 2');
  });

  it('detects a truncated tail (head points past the last row)', () => {
    const rows = [row(1, PAYLOAD_1, '', h1)];
    const result = verifyChainRows(rows, 'sha256', { lastSeq: '2', lastHash: h2, algorithm: 'sha256' });
    expect(result.ok).toBe(false);
    expect(result.breaks.some((b) => b.kind === 'HEAD_MISMATCH')).toBe(true);
  });

  it('accepts an empty chain', () => {
    const result = verifyChainRows([], 'sha256', { lastSeq: '0', lastHash: '', algorithm: 'sha256' });
    expect(result.ok).toBe(true);
    expect(result.checked).toBe(0);
  });
});
