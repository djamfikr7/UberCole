// apps/backend/src/services/tip.test.ts
import { describe, it, expect } from 'vitest';
import { TIP_MIN, TIP_MAX, TIP_CHIPS_DZD, validateTipAmount } from './payments.service';

describe('validateTipAmount', () => {
  it('accepts chip values and bounds', () => {
    expect(validateTipAmount(50)).toBeNull();
    expect(validateTipAmount(TIP_MIN)).toBeNull();
    expect(validateTipAmount(TIP_MAX)).toBeNull();
  });
  it('rejects zero, negative, fractional, over-max, non-finite', () => {
    for (const v of [0, -5, 12.5, TIP_MAX + 1, NaN, Infinity]) {
      expect(validateTipAmount(v)).not.toBeNull();
    }
  });
  it('exposes DZD chips 50/100/200', () => {
    expect(TIP_CHIPS_DZD).toEqual([50, 100, 200]);
  });
});
