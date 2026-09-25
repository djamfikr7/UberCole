import { describe, it, expect } from 'vitest';
import { generateStartPin, isPinFormat, canAttemptPin, redactStartPin } from './trip-pin';

describe('trip PIN helpers', () => {
  it('generates 4-digit PINs', () => {
    for (let i = 0; i < 50; i++) {
      const pin = generateStartPin();
      expect(pin).toMatch(/^\d{4}$/);
    }
  });
  it('validates format', () => {
    expect(isPinFormat('1234')).toBe(true);
    expect(isPinFormat('123')).toBe(false);
    expect(isPinFormat('abcd')).toBe(false);
    expect(isPinFormat('')).toBe(false);
  });
  it('locks out after 5 attempts', () => {
    expect(canAttemptPin(0)).toBe(true);
    expect(canAttemptPin(4)).toBe(true);
    expect(canAttemptPin(5)).toBe(false);
  });
  it('redacts PIN from non-riders and pre-match riders', () => {
    const trip = { id: 't', riderId: 'r1', status: 'MATCHED', startPin: '1234' } as any;
    expect((redactStartPin(trip, { role: 'RIDER', userId: 'r1' }) as any).startPin).toBe('1234');
    expect((redactStartPin(trip, { role: 'DRIVER', userId: 'd1' }) as any).startPin).toBeNull();
    const early = { ...trip, status: 'MATCHING' };
    expect((redactStartPin(early, { role: 'RIDER', userId: 'r1' }) as any).startPin).toBeNull();
    const admin = redactStartPin(trip, { role: 'ADMIN', userId: 'a' }) as any;
    expect(admin.startPin).toBe('1234');
  });
});
