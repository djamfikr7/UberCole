/**
 * ledger.service.test.ts — pure money math of the double-entry core.
 *
 * The database-backed guarantees (deferred balance trigger, append-only,
 * idempotent replay, optimistic locking under concurrency) are covered by
 * `ledger.integration.test.ts`.
 */

import { describe, it, expect } from 'vitest';
import { Prisma } from '@prisma/client';
import {
  assertBalanced,
  formatMinor,
  ledgerKey,
  signedDeltaMinor,
  toMinorUnits,
  LedgerError,
  LedgerAccountKind as K,
  LedgerDirection as D,
} from './ledger.service.js';

describe('toMinorUnits', () => {
  it('converts whole and fractional amounts exactly', () => {
    expect(toMinorUnits(0)).toBe(0n);
    expect(toMinorUnits(10)).toBe(1000n);
    expect(toMinorUnits('10.5')).toBe(1050n);
    expect(toMinorUnits('10.05')).toBe(1005n);
    expect(toMinorUnits(8.33)).toBe(833n);
  });

  it('accepts Prisma Decimal values', () => {
    expect(toMinorUnits(new Prisma.Decimal('123.45'))).toBe(12345n);
    expect(toMinorUnits(new Prisma.Decimal('-0.07'))).toBe(-7n);
  });

  it('rejects invalid amounts', () => {
    for (const bad of ['abc', '', '1.234', NaN, Infinity]) {
      expect(() => toMinorUnits(bad as never)).toThrow(LedgerError);
    }
  });
});

describe('formatMinor', () => {
  it('round-trips through toMinorUnits', () => {
    for (const value of [0n, 5n, -5n, 1005n, -1005n, -150n, 999999n]) {
      expect(toMinorUnits(formatMinor(value))).toBe(value);
    }
  });

  it('pads small remainders (no 0.5 instead of 0.05)', () => {
    expect(formatMinor(-5n)).toBe('-0.05');
    expect(formatMinor(5n)).toBe('0.05');
    expect(formatMinor(-150n)).toBe('-1.50');
  });
});

describe('signedDeltaMinor', () => {
  it('increases credit-normal accounts on CREDIT', () => {
    expect(signedDeltaMinor(K.USER_WALLET, D.CREDIT, 100n)).toBe(100n);
    expect(signedDeltaMinor(K.DRIVER_PAYABLE, D.CREDIT, 100n)).toBe(100n);
    expect(signedDeltaMinor(K.PLATFORM_REVENUE, D.CREDIT, 100n)).toBe(100n);
  });

  it('decreases credit-normal accounts on DEBIT', () => {
    expect(signedDeltaMinor(K.USER_WALLET, D.DEBIT, 100n)).toBe(-100n);
    expect(signedDeltaMinor(K.DRIVER_PAYABLE, D.DEBIT, 100n)).toBe(-100n);
  });

  it('increases debit-normal accounts on DEBIT', () => {
    expect(signedDeltaMinor(K.PLATFORM_FLOAT, D.DEBIT, 100n)).toBe(100n);
    expect(signedDeltaMinor(K.CASH_CLEARING, D.DEBIT, 100n)).toBe(100n);
    expect(signedDeltaMinor(K.RIDER_RECEIVABLE, D.DEBIT, 100n)).toBe(100n);
  });

  it('decreases debit-normal accounts on CREDIT', () => {
    expect(signedDeltaMinor(K.CASH_CLEARING, D.CREDIT, 100n)).toBe(-100n);
  });
});

describe('assertBalanced', () => {
  const posting = (kind: K, direction: D, amount: number) => ({
    ownerType: 'USER' as const,
    ownerId: 'u1',
    kind,
    direction,
    amount,
  });

  it('accepts a balanced two-leg posting', () => {
    expect(() =>
      assertBalanced([posting(K.USER_WALLET, D.DEBIT, 100), posting(K.PLATFORM_FLOAT, D.CREDIT, 100)], 'DZD'),
    ).not.toThrow();
  });

  it('accepts a balanced multi-leg posting (fare split)', () => {
    expect(() =>
      assertBalanced(
        [
          posting(K.CASH_CLEARING, D.DEBIT, 1000),
          posting(K.DRIVER_PAYABLE, D.CREDIT, 750),
          posting(K.PLATFORM_REVENUE, D.CREDIT, 250),
        ],
        'DZD',
      ),
    ).not.toThrow();
  });

  it('rejects an unbalanced posting', () => {
    try {
      assertBalanced([posting(K.USER_WALLET, D.DEBIT, 100), posting(K.PLATFORM_FLOAT, D.CREDIT, 99.99)], 'DZD');
      throw new Error('should have thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(LedgerError);
      expect((error as LedgerError).code).toBe('UNBALANCED');
    }
  });

  it('rejects an empty posting', () => {
    expect(() => assertBalanced([], 'DZD')).toThrow(/at least one posting/);
  });

  it('rejects zero and negative amounts', () => {
    expect(() =>
      assertBalanced([posting(K.USER_WALLET, D.DEBIT, 0), posting(K.PLATFORM_FLOAT, D.CREDIT, 0)], 'DZD'),
    ).toThrow(LedgerError);
    expect(() =>
      assertBalanced([posting(K.USER_WALLET, D.DEBIT, -100), posting(K.PLATFORM_FLOAT, D.CREDIT, -100)], 'DZD'),
    ).toThrow(LedgerError);
  });
});

describe('ledgerKey', () => {
  it('joins parts deterministically', () => {
    expect(ledgerKey('trip', 'abc', 'cash')).toBe('trip:abc:cash');
    expect(ledgerKey('trip', 'abc', 'cash')).toBe(ledgerKey('trip', 'abc', 'cash'));
  });
});
