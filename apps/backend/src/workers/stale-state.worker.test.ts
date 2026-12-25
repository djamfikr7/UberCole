import { describe, it, expect } from 'vitest';
import { isStaleTrip, isStaleDelivery, STALE_CANCEL_REASON } from './stale-state.worker';

describe('stale-state predicates', () => {
  const now = Date.now();
  const old = new Date(now - 25 * 60 * 60 * 1000);
  const recent = new Date(now - 60 * 60 * 1000);

  it('flags old non-terminal non-SCHEDULED trips as stale (measured from updatedAt)', () => {
    expect(isStaleTrip({ status: 'MATCHED', updatedAt: old }, now)).toBe(true);
    expect(isStaleTrip({ status: 'DRIVER_ARRIVING', updatedAt: old }, now)).toBe(true);
    expect(isStaleTrip({ status: 'MATCHED', updatedAt: recent }, now)).toBe(false);
    // A long-requested trip that advanced recently must NOT be reaped (F09).
    expect(isStaleTrip({ status: 'IN_PROGRESS', updatedAt: recent }, now)).toBe(false);
  });
  it('never flags terminal trips or future SCHEDULED trips', () => {
    expect(isStaleTrip({ status: 'COMPLETED', updatedAt: old }, now)).toBe(false);
    expect(isStaleTrip({ status: 'NO_DRIVER_FOUND', updatedAt: old }, now)).toBe(false);
    expect(isStaleTrip({ status: 'CANCELLED_BY_RIDER', updatedAt: old }, now)).toBe(false);
    expect(
      isStaleTrip(
        { status: 'SCHEDULED', updatedAt: old, scheduledFor: new Date(now + 60 * 60 * 1000) },
        now,
      ),
    ).toBe(false);
  });
  it('flags SCHEDULED trips whose window passed', () => {
    expect(
      isStaleTrip(
        { status: 'SCHEDULED', updatedAt: old, scheduledFor: new Date(now - 60 * 1000) },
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
