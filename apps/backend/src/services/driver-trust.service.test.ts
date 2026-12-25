/**
 * driver-trust.service.test.ts — pure scoring ladder for driver trust.
 *
 * The DB-backed flag collection and enforcement are exercised through the
 * admin route in the E2E suite; here every stage boundary is proven without a
 * database.
 */

import { describe, it, expect } from 'vitest';
import {
  GRACE_MIN_SCORE,
  PERMANENT_AFTER_SUSPENSIONS,
  STAGE_THRESHOLDS,
  scoreDriverTrust,
  type DriverTrustSignals,
  type RiskFlag,
} from './driver-trust.service.js';

const clean: DriverTrustSignals = {
  ratingAvg: 5,
  totalTrips: 500,
  acceptanceRate: 0.95,
  cancellationRate: 0.02,
  unconfirmedPayments: 0,
  lateConfirmations: 0,
  complaintCount: 0,
  priorSuspensions: 0,
  flags: [],
};

const withSignals = (overrides: Partial<DriverTrustSignals>): DriverTrustSignals => ({
  ...clean,
  ...overrides,
});

const flag = (severity: RiskFlag['severity'], code: RiskFlag['code'] = 'FARE_FARMING'): RiskFlag => ({
  code,
  severity,
  detail: 'test flag',
});

describe('scoreDriverTrust', () => {
  it('gives a clean driver a high score and NORMAL stage', () => {
    const result = scoreDriverTrust(clean);
    expect(result.score).toBeGreaterThanOrEqual(90);
    expect(result.stage).toBe('NORMAL');
    expect(result.recommendedAction).toBe('NONE');
    expect(result.flags).toHaveLength(0);
  });

  it('is deterministic and bounded 0..100', () => {
    const a = scoreDriverTrust(clean);
    const b = scoreDriverTrust(clean);
    expect(a.score).toBe(b.score);
    for (const signals of [
      clean,
      withSignals({ ratingAvg: 0, acceptanceRate: 0, cancellationRate: 1, unconfirmedPayments: 99, complaintCount: 99, priorSuspensions: 9 }),
    ]) {
      const { score } = scoreDriverTrust(signals);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(100);
    }
  });

  it('walks down the ladder as quality drops', () => {
    const watch = scoreDriverTrust(withSignals({ ratingAvg: 3.5, acceptanceRate: 0.45, cancellationRate: 0.25 }));
    const warning = scoreDriverTrust(withSignals({ ratingAvg: 3.2, acceptanceRate: 0.4, cancellationRate: 0.35, complaintCount: 4 }));
    const probation = scoreDriverTrust(withSignals({ ratingAvg: 2.8, acceptanceRate: 0.3, cancellationRate: 0.4, complaintCount: 6, unconfirmedPayments: 3 }));

    expect(watch.score).toBeLessThan(STAGE_THRESHOLDS.watch);
    expect([watch.stage, watch.recommendedAction]).toEqual(['WATCH', 'MONITOR']);
    expect(warning.stage).toBe('WARNING');
    expect(warning.recommendedAction).toBe('WARN');
    expect(probation.stage).toBe('PROBATION');
    expect(probation.recommendedAction).toBe('PROBATION_ONLY');
  });

  it('moves a badly performing driver to suspension review', () => {
    const result = scoreDriverTrust(withSignals({
      ratingAvg: 1.5,
      acceptanceRate: 0.1,
      cancellationRate: 0.8,
      unconfirmedPayments: 10,
      complaintCount: 20,
    }));
    expect(result.stage).toBe('SUSPENSION_REVIEW');
    expect(result.recommendedAction).toBe('TEMPORARY_SUSPENSION');
    expect(result.reasons.length).toBeGreaterThan(0);
  });

  it('escalates repeat offenders to permanent suspension', () => {
    const result = scoreDriverTrust(withSignals({
      ratingAvg: 2,
      unconfirmedPayments: 8,
      priorSuspensions: PERMANENT_AFTER_SUSPENSIONS,
      // The DB collector raises this HIGH flag when the count is reached.
      flags: [flag('HIGH', 'REPEAT_SUSPENSIONS')],
    }));
    expect(result.stage).toBe('SUSPENSION_REVIEW');
    expect(result.recommendedAction).toBe('PERMANENT_SUSPENSION');
  });

  it('forces review on a single HIGH fraud flag even with a good score', () => {
    const result = scoreDriverTrust(withSignals({ flags: [flag('HIGH', 'SAME_PHONE_COLLUSION')] }));
    expect(result.stage).toBe('SUSPENSION_REVIEW');
  });

  it('applies a grace floor to new drivers without fraud flags', () => {
    const newDriver = scoreDriverTrust(withSignals({ totalTrips: 2, ratingAvg: 3, acceptanceRate: 0.5 }));
    expect(newDriver.score).toBeGreaterThanOrEqual(GRACE_MIN_SCORE);
    expect(newDriver.reasons.some((reason) => reason.includes('grace'))).toBe(true);
  });

  it('does not protect a new driver with a HIGH fraud flag', () => {
    const newDriver = scoreDriverTrust(withSignals({ totalTrips: 2, flags: [flag('HIGH')] }));
    expect(newDriver.stage).toBe('SUSPENSION_REVIEW');
  });

  it('exposes every component for explainability', () => {
    const result = scoreDriverTrust(withSignals({ priorSuspensions: 2, flags: [flag('MEDIUM')] }));
    expect(Object.keys(result.components).sort()).toEqual(
      ['acceptance', 'cancellation', 'cash', 'complaints', 'flags', 'rating', 'suspensions'],
    );
    expect(result.components.suspensions).toBe(-16);
  });
});
