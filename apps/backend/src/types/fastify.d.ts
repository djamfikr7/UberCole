/**
 * Fastify type augmentation for UberCole backend.
 * Eliminates the need for `as any` casts on decorated properties.
 */

import type { PrismaClient } from '@prisma/client';
import type Redis from 'ioredis';
import type { Queue } from 'bullmq';
import type { FastifyRequest, FastifyReply } from 'fastify';

declare module 'fastify' {
  interface FastifyInstance {
    prisma: PrismaClient;
    redis: Redis;
    queues: {
      matching: Queue;
      notifications: Queue;
      billing: Queue;
    };
    jwtRefreshSecret: string;
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    authorize: (roles: string[]) => (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }

  interface FastifyRequest {
    user: {
      userId: string;
      role: string;
    };
  }
}
