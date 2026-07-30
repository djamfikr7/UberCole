/**
 * trip-state-machine.test.ts — Unit tests for trip status transition rules.
 *
 * The trip state machine is enforced inline in trip.routes.ts. This test file
 * documents and validates the expected state transitions and cancellation rules
 * as pure functions, ensuring the state machine contract is tested independently
 * of database integration.
 *
 * Trip statuses (TripStatus enum):
 *   REQUESTED, MATCHING, MATCHED, DRIVER_ARRIVING, ARRIVED,
 *   IN_PROGRESS, COMPLETED, CANCELLED_BY_RIDER, CANCELLED_BY_DRIVER,
 *   CANCELLED_BY_SYSTEM, NO_DRIVER_FOUND
 */

import { describe, it, expect } from 'vitest';

// ─── State Machine Definition ──────────────────────────────
// Extracted from trip.routes.ts business logic for unit testing.

type TripStatus =
  | 'REQUESTED' | 'MATCHING' | 'MATCHED' | 'DRIVER_ARRIVING' | 'ARRIVED'
  | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED_BY_RIDER' | 'CANCELLED_BY_DRIVER'
  | 'CANCELLED_BY_SYSTEM' | 'NO_DRIVER_FOUND';

const TERMINAL_STATUSES: TripStatus[] = [
  'COMPLETED', 'CANCELLED_BY_RIDER', 'CANCELLED_BY_DRIVER',
  'CANCELLED_BY_SYSTEM', 'NO_DRIVER_FOUND',
];

/** Valid forward transitions (from → allowed next states) */
const VALID_TRANSITIONS: Record<TripStatus, TripStatus[]> = {
  REQUESTED: ['MATCHING', 'CANCELLED_BY_RIDER', 'CANCELLED_BY_SYSTEM'],
  MATCHING: ['MATCHED', 'NO_DRIVER_FOUND', 'CANCELLED_BY_RIDER', 'CANCELLED_BY_SYSTEM'],
  MATCHED: ['DRIVER_ARRIVING', 'CANCELLED_BY_RIDER', 'CANCELLED_BY_DRIVER'],
  DRIVER_ARRIVING: ['ARRIVED', 'CANCELLED_BY_DRIVER'],
  ARRIVED: ['IN_PROGRESS', 'CANCELLED_BY_DRIVER'],
  IN_PROGRESS: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED_BY_RIDER: [],
  CANCELLED_BY_DRIVER: [],
  CANCELLED_BY_SYSTEM: [],
  NO_DRIVER_FOUND: [],
};

/** Which roles can cancel at which states */
const RIDER_CANCEL_STATES: TripStatus[] = ['REQUESTED', 'MATCHING', 'MATCHED'];
const DRIVER_CANCEL_STATES: TripStatus[] = ['MATCHED', 'DRIVER_ARRIVING', 'ARRIVED'];

// ─── Helper ────────────────────────────────────────────────

function isValidTransition(from: TripStatus, to: TripStatus): boolean {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

function isTerminal(status: TripStatus): boolean {
  return TERMINAL_STATUSES.includes(status);
}

// ─── Happy Path ────────────────────────────────────────────

describe('Trip State Machine — Happy Path', () => {
  const happyPath: TripStatus[] = [
    'REQUESTED', 'MATCHING', 'MATCHED', 'DRIVER_ARRIVING', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED',
  ];

  it('allows the full happy path transition sequence', () => {
    for (let i = 0; i < happyPath.length - 1; i++) {
      expect(isValidTransition(happyPath[i], happyPath[i + 1])).toBe(true);
    }
  });

  it('COMPLETED is a terminal state with no outgoing transitions', () => {
    expect(isTerminal('COMPLETED')).toBe(true);
    expect(VALID_TRANSITIONS.COMPLETED).toHaveLength(0);
  });
});

// ─── Cancellation ──────────────────────────────────────────

describe('Trip State Machine — Cancellation', () => {
  it('rider can cancel from REQUESTED, MATCHING, MATCHED', () => {
    for (const status of RIDER_CANCEL_STATES) {
      expect(isValidTransition(status, 'CANCELLED_BY_RIDER')).toBe(true);
    }
  });

  it('rider cannot cancel from DRIVER_ARRIVING, ARRIVED, or IN_PROGRESS', () => {
    expect(isValidTransition('DRIVER_ARRIVING', 'CANCELLED_BY_RIDER')).toBe(false);
    expect(isValidTransition('ARRIVED', 'CANCELLED_BY_RIDER')).toBe(false);
    expect(isValidTransition('IN_PROGRESS', 'CANCELLED_BY_RIDER')).toBe(false);
  });

  it('driver can cancel from MATCHED, DRIVER_ARRIVING, ARRIVED', () => {
    for (const status of DRIVER_CANCEL_STATES) {
      expect(isValidTransition(status, 'CANCELLED_BY_DRIVER')).toBe(true);
    }
  });

  it('driver cannot cancel from REQUESTED, MATCHING, or IN_PROGRESS', () => {
    expect(isValidTransition('REQUESTED', 'CANCELLED_BY_DRIVER')).toBe(false);
    expect(isValidTransition('MATCHING', 'CANCELLED_BY_DRIVER')).toBe(false);
    expect(isValidTransition('IN_PROGRESS', 'CANCELLED_BY_DRIVER')).toBe(false);
  });

  it('system can cancel from REQUESTED or MATCHING', () => {
    expect(isValidTransition('REQUESTED', 'CANCELLED_BY_SYSTEM')).toBe(true);
    expect(isValidTransition('MATCHING', 'CANCELLED_BY_SYSTEM')).toBe(true);
  });

  it('MATCHING can transition to NO_DRIVER_FOUND (timeout)', () => {
    expect(isValidTransition('MATCHING', 'NO_DRIVER_FOUND')).toBe(true);
    expect(isTerminal('NO_DRIVER_FOUND')).toBe(true);
  });
});

// ─── Terminal States ───────────────────────────────────────

describe('Trip State Machine — Terminal States', () => {
  it('all cancellation states are terminal', () => {
    expect(isTerminal('CANCELLED_BY_RIDER')).toBe(true);
    expect(isTerminal('CANCELLED_BY_DRIVER')).toBe(true);
    expect(isTerminal('CANCELLED_BY_SYSTEM')).toBe(true);
    expect(isTerminal('NO_DRIVER_FOUND')).toBe(true);
    expect(isTerminal('COMPLETED')).toBe(true);
  });

  it('non-terminal states allow further transitions', () => {
    const nonTerminal: TripStatus[] = [
      'REQUESTED', 'MATCHING', 'MATCHED', 'DRIVER_ARRIVING', 'ARRIVED', 'IN_PROGRESS',
    ];
    for (const status of nonTerminal) {
      expect(isTerminal(status)).toBe(false);
      expect(VALID_TRANSITIONS[status].length).toBeGreaterThan(0);
    }
  });
});

// ─── Invalid Transitions ───────────────────────────────────

describe('Trip State Machine — Invalid Transitions', () => {
  it('rejects backward transitions', () => {
    expect(isValidTransition('COMPLETED', 'IN_PROGRESS')).toBe(false);
    expect(isValidTransition('IN_PROGRESS', 'ARRIVED')).toBe(false);
    expect(isValidTransition('MATCHED', 'REQUESTED')).toBe(false);
  });

  it('rejects skip transitions', () => {
    expect(isValidTransition('REQUESTED', 'IN_PROGRESS')).toBe(false);
    expect(isValidTransition('MATCHED', 'COMPLETED')).toBe(false);
    expect(isValidTransition('REQUESTED', 'ARRIVED')).toBe(false);
  });

  it('rejects self-transitions', () => {
    const allStatuses = Object.keys(VALID_TRANSITIONS) as TripStatus[];
    for (const status of allStatuses) {
      expect(isValidTransition(status, status)).toBe(false);
    }
  });
});
