import { describe, it, expect } from 'vitest';
import { isStaleTrip, isStaleDelivery, STALE_CANCEL_REASON } from './stale-state.worker';

describe('stale-state predicates', () => {
  const now = Date.now();
  const old = new Date(now - 25 * 60 * 60 * 1000);
  const recent = new Date(now - 60 * 60 * 1000);

  it('flags old non-terminal non-SCHEDULED trips as stale', () => {
    expect(isStaleTrip({ status: 'MATCHED', requestedAt: old }, now)).toBe(true);
    expect(isStaleTrip({ status: 'DRIVER_ARRIVING', requestedAt: old }, now)).toBe(true);
    expect(isStaleTrip({ status: 'MATCHED', requestedAt: recent }, now)).toBe(false);
  });
  it('never flags terminal trips or future SCHEDULED trips', () => {
    expect(isStaleTrip({ status: 'COMPLETED', requestedAt: old }, now)).toBe(false);
    expect(isStaleTrip({ status: 'NO_DRIVER_FOUND', requestedAt: old }, now)).toBe(false);
    expect(isStaleTrip({ status: 'CANCELLED_BY_RIDER', requestedAt: old }, now)).toBe(false);
    expect(
      isStaleTrip(
        { status: 'SCHEDULED', requestedAt: old, scheduledFor: new Date(now + 60 * 60 * 1000) },
        now,
      ),
    ).toBe(false);
  });
  it('flags SCHEDULED trips whose window passed', () => {
    expect(
      isStaleTrip(
        { status: 'SCHEDULED', requestedAt: old, scheduledFor: new Date(now - 60 * 1000) },
        now,
      ),
    ).toBe(true);
  });
  it('flags old REQUESTED and ASSIGNED deliveries', () => {
    expect(isStaleDelivery({ status: 'REQUESTED', createdAt: old }, now)).toBe(true);
    expect(isStaleDelivery({ status: 'REQUESTED', createdAt: recent }, now)).toBe(false);
    expect(isStaleDelivery({ status: 'ASSIGNED', createdAt: old }, now)).toBe(true);
    expect(isStaleDelivery({ status: 'ASSIGNED', createdAt: recent }, now)).toBe(false);
    expect(isStaleDelivery({ status: 'DELIVERED', createdAt: old }, now)).toBe(false);
  });
  it('uses a stable cancel reason', () => {
    expect(STALE_CANCEL_REASON).toBe('STALE_AUTO_CANCEL');
  });
});
