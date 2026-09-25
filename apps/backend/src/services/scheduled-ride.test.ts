import { describe, it, expect } from 'vitest';
import { SCHEDULE_MIN_LEAD_MS, SCHEDULE_MAX_AHEAD_MS, MATCH_LEAD_MS, validateScheduledFor, computeMatchDelayMs } from './scheduled-ride';

describe('scheduled rides', () => {
  it('exposes window constants (60min / 7d / 15min lead)', () => {
    expect(SCHEDULE_MIN_LEAD_MS).toBe(60 * 60 * 1000);
    expect(SCHEDULE_MAX_AHEAD_MS).toBe(7 * 24 * 60 * 60 * 1000);
    expect(MATCH_LEAD_MS).toBe(15 * 60 * 1000);
  });
  it('accepts in-window times', () => {
    const now = Date.now();
    expect(validateScheduledFor(new Date(now + 2 * 60 * 60 * 1000), now)).toBeNull();
  });
  it('rejects too-soon, too-far, past, invalid', () => {
    const now = Date.now();
    expect(validateScheduledFor(new Date(now + 30 * 60 * 1000), now)).toBe('SCHEDULE_TOO_SOON');
    expect(validateScheduledFor(new Date(now + 8 * 24 * 60 * 60 * 1000), now)).toBe('SCHEDULE_TOO_FAR');
    expect(validateScheduledFor(new Date(now - 1000), now)).toBe('SCHEDULE_TOO_SOON');
    expect(validateScheduledFor(new Date('invalid'), now)).toBe('SCHEDULE_INVALID');
  });
  it('computes delay until match-lead moment', () => {
    const now = Date.now();
    const at = new Date(now + 2 * 60 * 60 * 1000);
    expect(computeMatchDelayMs(at, now)).toBe(2 * 60 * 60 * 1000 - 15 * 60 * 1000);
  });
});
