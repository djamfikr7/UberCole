/**
 * wallet-business-rules.test.ts — Unit tests for wallet business rules.
 *
 * Tests the wallet validation rules and business constraints defined in
 * wallet.routes.ts: top-up cap, payment method restriction, withdrawal
 * balance check, and transaction ledger integrity.
 *
 * Uses Zod schema validation and pure function testing — no database needed.
 */

import { describe, it, expect } from 'vitest';
import { z } from 'zod';

// ─── Schema Definitions (mirror wallet.routes.ts) ──────────

const topUpSchema = z.object({
  amount: z.number().positive().max(500),
  paymentMethod: z.enum(['CASH']).default('CASH'),
  reference: z.string().max(200).optional(),
  note: z.string().max(500).optional(),
});

const withdrawSchema = z.object({
  amount: z.number().positive(),
  destination: z.string().optional(),
});

// ─── Top-Up Validation ─────────────────────────────────────

describe('Wallet Top-Up Schema', () => {
  it('accepts a valid top-up request', () => {
    const result = topUpSchema.safeParse({ amount: 100, paymentMethod: 'CASH' });
    expect(result.success).toBe(true);
  });

  it('accepts top-up with optional reference and note', () => {
    const result = topUpSchema.safeParse({
      amount: 50,
      paymentMethod: 'CASH',
      reference: 'receipt-123',
      note: 'Paid at kiosk',
    });
    expect(result.success).toBe(true);
  });

  it('defaults paymentMethod to CASH when omitted', () => {
    const result = topUpSchema.safeParse({ amount: 25 });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.paymentMethod).toBe('CASH');
    }
  });

  it('rejects top-up amount exceeding $500 cap', () => {
    const result = topUpSchema.safeParse({ amount: 501, paymentMethod: 'CASH' });
    expect(result.success).toBe(false);
  });

  it('rejects top-up with zero amount', () => {
    const result = topUpSchema.safeParse({ amount: 0, paymentMethod: 'CASH' });
    expect(result.success).toBe(false);
  });

  it('rejects top-up with negative amount', () => {
    const result = topUpSchema.safeParse({ amount: -10, paymentMethod: 'CASH' });
    expect(result.success).toBe(false);
  });

  it('rejects non-CASH payment method', () => {
    const result = topUpSchema.safeParse({ amount: 100, paymentMethod: 'CARD' });
    expect(result.success).toBe(false);
  });

  it('accepts minimum valid top-up ($0.01)', () => {
    const result = topUpSchema.safeParse({ amount: 0.01, paymentMethod: 'CASH' });
    expect(result.success).toBe(true);
  });

  it('accepts maximum valid top-up ($500)', () => {
    const result = topUpSchema.safeParse({ amount: 500, paymentMethod: 'CASH' });
    expect(result.success).toBe(true);
  });

  it('rejects note exceeding 500 characters', () => {
    const result = topUpSchema.safeParse({
      amount: 100,
      paymentMethod: 'CASH',
      note: 'x'.repeat(501),
    });
    expect(result.success).toBe(false);
  });
});

// ─── Withdrawal Validation ─────────────────────────────────

describe('Wallet Withdrawal Schema', () => {
  it('accepts a valid withdrawal request', () => {
    const result = withdrawSchema.safeParse({ amount: 50 });
    expect(result.success).toBe(true);
  });

  it('accepts withdrawal with optional destination', () => {
    const result = withdrawSchema.safeParse({ amount: 100, destination: 'bank-account-123' });
    expect(result.success).toBe(true);
  });

  it('rejects zero amount withdrawal', () => {
    const result = withdrawSchema.safeParse({ amount: 0 });
    expect(result.success).toBe(false);
  });

  it('rejects negative amount withdrawal', () => {
    const result = withdrawSchema.safeParse({ amount: -50 });
    expect(result.success).toBe(false);
  });

  it('rejects missing amount', () => {
    const result = withdrawSchema.safeParse({});
    expect(result.success).toBe(false);
  });
});

// ─── Withdrawal Balance Check ──────────────────────────────

describe('Wallet Withdrawal Balance Check', () => {
  function canWithdraw(balance: number, amount: number): boolean {
    return balance >= amount;
  }

  it('allows withdrawal when balance is sufficient', () => {
    expect(canWithdraw(100, 50)).toBe(true);
    expect(canWithdraw(100, 100)).toBe(true);
  });

  it('rejects withdrawal when balance is insufficient', () => {
    expect(canWithdraw(50, 100)).toBe(false);
    expect(canWithdraw(0, 1)).toBe(false);
  });

  it('allows exact balance withdrawal', () => {
    expect(canWithdraw(250.5, 250.5)).toBe(true);
  });
});

// ─── Transaction Ledger Integrity ──────────────────────────

describe('Wallet Transaction Ledger', () => {
  type LedgerEntry = {
    type: string;
    amount: number;
    balanceAfter: number;
  };

  function computeBalance(entries: LedgerEntry[]): number {
    if (entries.length === 0) return 0;
    return entries[entries.length - 1].balanceAfter;
  }

  function isLedgerConsistent(entries: LedgerEntry[], startingBalance: number): boolean {
    let expectedBalance = startingBalance;
    for (const entry of entries) {
      if (entry.type === 'WITHDRAWAL' || entry.type === 'TRIP_PAYMENT') {
        expectedBalance -= entry.amount;
      } else {
        expectedBalance += entry.amount;
      }
      if (Math.abs(entry.balanceAfter - expectedBalance) > 0.001) return false;
    }
    return true;
  }

  it('computes correct final balance from ledger', () => {
    const entries: LedgerEntry[] = [
      { type: 'TOP_UP', amount: 100, balanceAfter: 100 },
      { type: 'TRIP_PAYMENT', amount: 20, balanceAfter: 80 },
      { type: 'TOP_UP', amount: 50, balanceAfter: 130 },
    ];
    expect(computeBalance(entries)).toBe(130);
  });

  it('validates ledger consistency (all balanceAfter values match)', () => {
    const entries: LedgerEntry[] = [
      { type: 'TOP_UP', amount: 100, balanceAfter: 100 },
      { type: 'TRIP_PAYMENT', amount: 25, balanceAfter: 75 },
      { type: 'WITHDRAWAL', amount: 30, balanceAfter: 45 },
    ];
    expect(isLedgerConsistent(entries, 0)).toBe(true);
  });

  it('detects inconsistent ledger (wrong balanceAfter)', () => {
    const entries: LedgerEntry[] = [
      { type: 'TOP_UP', amount: 100, balanceAfter: 100 },
      { type: 'TRIP_PAYMENT', amount: 25, balanceAfter: 80 }, // should be 75
    ];
    expect(isLedgerConsistent(entries, 0)).toBe(false);
  });

  it('handles empty ledger', () => {
    expect(computeBalance([])).toBe(0);
    expect(isLedgerConsistent([], 0)).toBe(true);
  });

  it('handles driver earning credit', () => {
    const entries: LedgerEntry[] = [
      { type: 'TRIP_EARNING', amount: 7.5, balanceAfter: 7.5 },
      { type: 'TRIP_EARNING', amount: 15.0, balanceAfter: 22.5 },
      { type: 'WITHDRAWAL', amount: 20.0, balanceAfter: 2.5 },
    ];
    expect(isLedgerConsistent(entries, 0)).toBe(true);
    expect(computeBalance(entries)).toBe(2.5);
  });
});
