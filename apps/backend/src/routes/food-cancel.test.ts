// apps/backend/src/routes/food-cancel.test.ts
import { describe, it, expect } from 'vitest';

import { canMerchantCancel, shouldCascadeCancel } from './food-cancel.js';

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

describe('cascade cancel guard', () => {
  it('cascades for REQUESTED and ASSIGNED', () => {
    expect(shouldCascadeCancel('REQUESTED')).toBe(true);
    expect(shouldCascadeCancel('ASSIGNED')).toBe(true);
  });
  it('does not cascade for PICKED_UP, DELIVERED, CANCELLED, or null', () => {
    expect(shouldCascadeCancel('PICKED_UP')).toBe(false);
    expect(shouldCascadeCancel('DELIVERED')).toBe(false);
    expect(shouldCascadeCancel('CANCELLED')).toBe(false);
    expect(shouldCascadeCancel(null)).toBe(false);
  });
});
