import { describe, it, expect } from 'vitest';
import { SOCKET_ALLOWED_TRIP_STATUSES } from './socket.handlers';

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
