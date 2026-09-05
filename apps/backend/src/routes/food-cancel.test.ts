// apps/backend/src/routes/food-cancel.test.ts
import { describe, it, expect } from 'vitest';

// Pure guard extracted for testability: only CREATED/CONFIRMED may cancel.
export function canMerchantCancel(orderStatus: string): boolean {
  return orderStatus === 'CREATED' || orderStatus === 'CONFIRMED';
}

describe('merchant cancel guard', () => {
  it('allows CREATED and CONFIRMED', () => {
    expect(canMerchantCancel('CREATED')).toBe(true);
    expect(canMerchantCancel('CONFIRMED')).toBe(true);
  });
  it('rejects DELIVERED and CANCELLED', () => {
    expect(canMerchantCancel('DELIVERED')).toBe(false);
    expect(canMerchantCancel('CANCELLED')).toBe(false);
  });
});
