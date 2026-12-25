import { describe, it, expect } from 'vitest';
import { ACTIVE_TRIP_STATUSES, STALE_ACTIVE_AFTER_MS, isTripActiveStatus, activeSince } from './trip-status';

describe('trip status definitions', () => {
  it('covers all 7 non-terminal statuses incl SCHEDULED', () => {
    expect([...ACTIVE_TRIP_STATUSES]).toContain('SCHEDULED');
    expect(ACTIVE_TRIP_STATUSES).toHaveLength(7);
  });
  it('recognizes active vs terminal statuses', () => {
    expect(isTripActiveStatus('MATCHED')).toBe(true);
    expect(isTripActiveStatus('SCHEDULED')).toBe(true);
    expect(isTripActiveStatus('COMPLETED')).toBe(false);
    expect(isTripActiveStatus('NO_DRIVER_FOUND')).toBe(false);
    expect(isTripActiveStatus('CANCELLED_BY_RIDER')).toBe(false);
  });
  it('stale horizon is exactly 24h', () => {
    expect(STALE_ACTIVE_AFTER_MS).toBe(24 * 60 * 60 * 1000);
  });
  it('activeSince returns ~24h ago', () => {
    const before = Date.now() - STALE_ACTIVE_AFTER_MS;
    const got = activeSince().getTime();
    expect(Math.abs(got - before)).toBeLessThan(5000);
  });
});
