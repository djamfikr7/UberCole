import { describe, it, expect } from 'vitest';
import { sumLegDistanceMeters, haversineDistance, MAX_TRIP_STOPS } from './pricing.service';
import { buildOsrmCoords } from './maps.service';

describe('multi-stop trips', () => {
  it('caps intermediate stops at 2', () => {
    expect(MAX_TRIP_STOPS).toBe(2);
  });

  it('sums leg distances over the pickup→stops→destination chain', () => {
    const points = [
      { lat: 36.75, lng: 3.06 }, // pickup (Algiers)
      { lat: 36.76, lng: 3.07 }, // stop 1
      { lat: 36.77, lng: 3.1 }, // destination
    ];
    const expected =
      haversineDistance(36.75, 3.06, 36.76, 3.07) +
      haversineDistance(36.76, 3.07, 36.77, 3.1);
    expect(sumLegDistanceMeters(points)).toBeCloseTo(expected, 6);
  });

  it('a 2-point chain equals the direct haversine distance', () => {
    const direct = haversineDistance(36.75, 3.06, 36.77, 3.1);
    expect(
      sumLegDistanceMeters([
        { lat: 36.75, lng: 3.06 },
        { lat: 36.77, lng: 3.1 },
      ]),
    ).toBeCloseTo(direct, 6);
  });

  it('a detour chain is longer than the direct distance', () => {
    const direct = sumLegDistanceMeters([
      { lat: 36.75, lng: 3.06 },
      { lat: 36.77, lng: 3.1 },
    ]);
    const via = sumLegDistanceMeters([
      { lat: 36.75, lng: 3.06 },
      { lat: 36.8, lng: 3.0 }, // detour north-west
      { lat: 36.77, lng: 3.1 },
    ]);
    expect(via).toBeGreaterThan(direct);
  });

  it('joins waypoints into an OSRM ;-separated lng,lat string', () => {
    expect(
      buildOsrmCoords([
        { lat: 36.75, lng: 3.06 },
        { lat: 36.76, lng: 3.07 },
        { lat: 36.77, lng: 3.1 },
      ]),
    ).toBe('3.06,36.75;3.07,36.76;3.1,36.77');
  });

  it('joins a 2-point route identically to the legacy format', () => {
    expect(
      buildOsrmCoords([
        { lat: 36.75, lng: 3.06 },
        { lat: 36.77, lng: 3.1 },
      ]),
    ).toBe('3.06,36.75;3.1,36.77');
  });
});
