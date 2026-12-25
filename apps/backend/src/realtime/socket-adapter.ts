/**
 * socket-adapter.ts — Socket.IO horizontal scaling.
 *
 * With the default in-memory adapter, rooms live inside one process: a driver
 * connected to instance A never receives an event emitted by instance B (or by
 * a separate worker process). The Redis adapter forwards every emit through
 * Redis pub/sub, so any number of API/worker processes share the same rooms.
 *
 * Enabled with SOCKET_REDIS_ADAPTER=true (off by default: a single local
 * process does not need it, and it costs two extra Redis connections).
 */

import type { Server } from 'socket.io';
import type Redis from 'ioredis';
import { createAdapter } from '@socket.io/redis-adapter';

export interface AdapterClients {
  pubClient: Redis;
  subClient: Redis;
}

export function attachRedisAdapter(io: Server, redis: Redis): AdapterClients {
  const pubClient = redis.duplicate();
  const subClient = redis.duplicate();
  io.adapter(createAdapter(pubClient, subClient));
  return { pubClient, subClient };
}
