/**
 * settlement-net.test.ts — Unit tests for computeMerchantNet.
 *
 * Pure function, no DB/mocks. Verifies the merchant net-of-commission
 * payout math: net = round2(subtotal − round2(subtotal × commissionRate)).
 */

import { describe, it, expect } from 'vitest';
import { computeMerchantNet } from './settlement.service';

describe('computeMerchantNet', () => {
  it('takes 15% commission off a 100 subtotal → 85', () => {
    expect(computeMerchantNet(100, 0.15)).toBe(85);
  });

  it('returns 0 for a 0 subtotal', () => {
    expect(computeMerchantNet(0, 0.15)).toBe(0);
  });

  it('honours a custom commission rate (100 @ 20% → 80)', () => {
    expect(computeMerchantNet(100, 0.2)).toBe(80);
  });

  it('rounds to 2 decimals like the settlement engine (10.005 @ 15% → 8.51)', () => {
    // commission = round2(10.005 × 0.15) = round2(1.50075) = 1.5
    // net = round2(10.005 − 1.5) = round2(8.505) = 8.51
    expect(computeMerchantNet(10.005, 0.15)).toBe(8.51);
  });

  it('handles fractional subtotals (99.99 @ 15% → 84.99)', () => {
    expect(computeMerchantNet(99.99, 0.15)).toBe(84.99);
  });

  it('sums per-order nets for payout total ([0.03,0.03] @ 15% → 0.06, not net-of-sum 0.05)', () => {
    const round2 = (n: number): number => Math.round(n * 100) / 100;
    const subtotals = [0.03, 0.03];
    const rate = 0.15;
    const sumOfNets = round2(subtotals.reduce((sum, s) => sum + computeMerchantNet(s, rate), 0));
    expect(sumOfNets).toBe(0.06);
    // net-of-sum diverges by a cent — the route must use sum-of-nets to match credited wallets
    expect(computeMerchantNet(round2(0.03 + 0.03), rate)).toBe(0.05);
  });
});
