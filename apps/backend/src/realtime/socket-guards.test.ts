import { describe, it, expect } from 'vitest';
import { SOCKET_ALLOWED_TRIP_STATUSES, canDriverGoOnline } from './socket.handlers';

describe('socket trip:status authorization', () => {
  it('only permits the ARRIVED transition over sockets', () => {
    // IN_PROGRESS must go through POST /trips/:id/start (PIN check);
    // everything else is a server-side transition.
    expect(SOCKET_ALLOWED_TRIP_STATUSES).toEqual(['ARRIVED']);
  });
  it('contains no PIN-sensitive or terminal statuses', () => {
    expect(SOCKET_ALLOWED_TRIP_STATUSES).not.toContain('IN_PROGRESS');
    expect(SOCKET_ALLOWED_TRIP_STATUSES).not.toContain('COMPLETED');
    expect(SOCKET_ALLOWED_TRIP_STATUSES).not.toContain('CANCELLED_BY_RIDER');
  });
});

describe('socket driver:status suspension guard', () => {
  it('allows a healthy driver online', () => {
    expect(canDriverGoOnline('ONLINE', false)).toBe(true);
    expect(canDriverGoOnline('OFFLINE', false)).toBe(true);
  });
  it('rejects a suspended driver even if the profile status is stale', () => {
    expect(canDriverGoOnline('ONLINE', true)).toBe(false);
  });
  it('rejects both suspension statuses', () => {
    expect(canDriverGoOnline('SUSPENDED_TEMPORARY', false)).toBe(false);
    expect(canDriverGoOnline('SUSPENDED_PERMANENT', false)).toBe(false);
  });
});
