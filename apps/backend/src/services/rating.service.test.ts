import { describe, expect, it } from 'vitest';
import { summarizeRatings } from './rating.service.js';

const NOW = new Date('2026-12-14T00:00:00.000Z');
const DAY_MS = 24 * 60 * 60 * 1000;

function daysAgo(days: number): Date {
  return new Date(NOW.getTime() - days * DAY_MS);
}

describe('summarizeRatings', () => {
  it('returns zeroes for an empty or entirely invalid sample', () => {
    expect(summarizeRatings([], { now: NOW })).toEqual({
      avgRating: 0,
      weightedRating: 0,
      totalRatings: 0,
      halfLifeDays: 90,
    });
    expect(
      summarizeRatings(
        [
          { score: 0, createdAt: NOW },
          { score: 6, createdAt: NOW },
          { score: 5, createdAt: 'not-a-date' },
        ],
        { now: NOW },
      ).totalRatings,
    ).toBe(0);
  });

  it('keeps the arithmetic and weighted averages identical for a flat history', () => {
    const result = summarizeRatings(
      [
        { score: 4, createdAt: daysAgo(1) },
        { score: 4, createdAt: daysAgo(120) },
      ],
      { now: NOW },
    );

    expect(result.avgRating).toBe(4);
    expect(result.weightedRating).toBe(4);
    expect(result.totalRatings).toBe(2);
  });

  it('weights recent ratings more heavily than old ones', () => {
    const result = summarizeRatings(
      [
        { score: 5, createdAt: daysAgo(0) },
        { score: 1, createdAt: daysAgo(365) },
      ],
      { now: NOW, halfLifeDays: 90 },
    );

    expect(result.avgRating).toBe(3);
    // Old 1-star has ~1/16 the weight of today's 5-star.
    expect(result.weightedRating).toBeGreaterThan(4.5);
    expect(result.weightedRating).toBeLessThan(5);
    expect(result.halfLifeDays).toBe(90);
  });

  it('lets a long clean history recover after one old bad rating', () => {
    const ratings = [
      ...Array.from({ length: 20 }, () => ({ score: 5, createdAt: daysAgo(10) })),
      { score: 1, createdAt: daysAgo(365) },
    ];
    const result = summarizeRatings(ratings, { now: NOW });

    expect(result.avgRating).toBeLessThan(result.weightedRating);
    expect(result.weightedRating).toBeGreaterThan(4.9);
  });

  it('honours a custom half-life', () => {
    const ratings = [
      { score: 5, createdAt: daysAgo(0) },
      { score: 1, createdAt: daysAgo(30) },
    ];

    const fastDecay = summarizeRatings(ratings, { now: NOW, halfLifeDays: 7 });
    const slowDecay = summarizeRatings(ratings, { now: NOW, halfLifeDays: 365 });

    expect(fastDecay.weightedRating).toBeGreaterThan(slowDecay.weightedRating);
  });

  it('treats clock-skewed future timestamps as brand new rather than amplifying them', () => {
    const future = summarizeRatings(
      [
        { score: 1, createdAt: daysAgo(-30) },
        { score: 5, createdAt: NOW },
      ],
      { now: NOW },
    );

    expect(future.weightedRating).toBe(3);
  });

  it('accepts ISO strings and epoch milliseconds for createdAt', () => {
    const result = summarizeRatings(
      [
        { score: 3, createdAt: NOW.toISOString() },
        { score: 5, createdAt: NOW.getTime() },
      ],
      { now: NOW },
    );

    expect(result.avgRating).toBe(4);
    expect(result.weightedRating).toBe(4);
  });
});
