/**
 * auth-sessions.test.ts — session listing and remote revocation.
 *
 * These tests use an in-memory Prisma double, so they run without PostgreSQL
 * and cover the new endpoints independently of the existing DB-backed auth
 * integration suite.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { authRoutes } from './auth.routes.js';

const USER_ID = 'user-session-1';
const OTHER_USER_ID = 'user-session-2';
const NOW = new Date('2026-12-14T00:00:00.000Z');

let app: FastifyInstance | undefined;

type RefreshTokenMock = {
  findMany: ReturnType<typeof vi.fn>;
  findUnique: ReturnType<typeof vi.fn>;
  updateMany: ReturnType<typeof vi.fn>;
};

function createPrismaDouble(): { prisma: { refreshToken: RefreshTokenMock }; refreshToken: RefreshTokenMock } {
  const refreshToken: RefreshTokenMock = {
    findMany: vi.fn().mockResolvedValue([
      { id: 'session-1', createdAt: new Date('2026-12-10T00:00:00.000Z'), expiresAt: new Date('2026-12-17T00:00:00.000Z') },
      { id: 'session-2', createdAt: new Date('2026-12-01T00:00:00.000Z'), expiresAt: new Date('2026-12-08T00:00:00.000Z') },
    ]),
    findUnique: vi.fn(),
    updateMany: vi.fn().mockResolvedValue({ count: 2 }),
  };
  return { prisma: { refreshToken }, refreshToken };
}

async function buildApp(prisma: { refreshToken: RefreshTokenMock }): Promise<FastifyInstance> {
  app = Fastify();
  app.decorate('prisma', prisma as never);
  app.decorate('authenticate', async (request: any) => {
    request.user = { userId: USER_ID, role: 'RIDER' };
  });
  await app.register(authRoutes, { prefix: '/api/v1/auth' });
  await app.ready();
  return app;
}

afterEach(async () => {
  await app?.close();
  app = undefined;
  vi.useRealTimers();
});

describe('GET /api/v1/auth/sessions', () => {
  it('lists only the active sessions of the caller, without token values', async () => {
    const { prisma, refreshToken } = createPrismaDouble();
    const server = await buildApp(prisma);

    const response = await server.inject({ method: 'GET', url: '/api/v1/auth/sessions' });
    expect(response.statusCode).toBe(200);

    const body = JSON.parse(response.payload);
    expect(body.sessions).toHaveLength(2);
    expect(body.sessions[0]).toEqual({
      id: 'session-1',
      createdAt: '2026-12-10T00:00:00.000Z',
      expiresAt: '2026-12-17T00:00:00.000Z',
    });
    expect(JSON.stringify(body)).not.toContain('refreshToken');
    expect(refreshToken.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId: USER_ID, revoked: false }),
        select: { id: true, createdAt: true, expiresAt: true },
      }),
    );
  });
});

describe('DELETE /api/v1/auth/sessions/:id', () => {
  it('revokes a session owned by the caller', async () => {
    const { prisma, refreshToken } = createPrismaDouble();
    const server = await buildApp(prisma);

    const response = await server.inject({ method: 'DELETE', url: '/api/v1/auth/sessions/session-1' });
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.payload)).toEqual({ revoked: true, sessionId: 'session-1' });
    expect(refreshToken.updateMany).toHaveBeenCalledWith({
      where: { id: 'session-1', userId: USER_ID, revoked: false },
      data: { revoked: true },
    });
  });

  it('does not reveal whether another user session exists', async () => {
    const { prisma, refreshToken } = createPrismaDouble();
    refreshToken.updateMany.mockResolvedValue({ count: 0 });
    const server = await buildApp(prisma);

    const response = await server.inject({ method: 'DELETE', url: '/api/v1/auth/sessions/someone-elses' });
    expect(response.statusCode).toBe(404);
    expect(JSON.parse(response.payload).error).toBe('NOT_FOUND');
  });
});

describe('POST /api/v1/auth/sessions/revoke-others', () => {
  it('keeps the presented session and revokes the rest of the caller sessions', async () => {
    const { prisma, refreshToken } = createPrismaDouble();
    refreshToken.findUnique.mockResolvedValue({
      userId: USER_ID,
      revoked: false,
      // Relative to now: a pinned date would expire and fail the suite later.
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    refreshToken.updateMany.mockResolvedValue({ count: 1 });
    const server = await buildApp(prisma);

    const response = await server.inject({
      method: 'POST',
      url: '/api/v1/auth/sessions/revoke-others',
      payload: { refreshToken: 'current-token' },
    });
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.payload)).toEqual({ revoked: true, revokedCount: 1 });
    expect(refreshToken.updateMany).toHaveBeenCalledWith({
      where: { userId: USER_ID, revoked: false, token: { not: 'current-token' } },
      data: { revoked: true },
    });
  });

  it('rejects a token that belongs to another user', async () => {
    const { prisma, refreshToken } = createPrismaDouble();
    refreshToken.findUnique.mockResolvedValue({
      userId: OTHER_USER_ID,
      revoked: false,
      expiresAt: new Date(NOW.getTime() + 86_400_000),
    });
    const server = await buildApp(prisma);

    const response = await server.inject({
      method: 'POST',
      url: '/api/v1/auth/sessions/revoke-others',
      payload: { refreshToken: 'someone-elses-token' },
    });
    expect(response.statusCode).toBe(401);
    expect(refreshToken.updateMany).not.toHaveBeenCalled();
  });

  it('rejects a revoked token', async () => {
    const { prisma, refreshToken } = createPrismaDouble();
    refreshToken.findUnique.mockResolvedValue({
      userId: USER_ID,
      revoked: true,
      expiresAt: new Date(NOW.getTime() + 86_400_000),
    });
    const server = await buildApp(prisma);

    const response = await server.inject({
      method: 'POST',
      url: '/api/v1/auth/sessions/revoke-others',
      payload: { refreshToken: 'revoked-token' },
    });
    expect(response.statusCode).toBe(401);
  });

  it('validates the request body', async () => {
    const { prisma } = createPrismaDouble();
    const server = await buildApp(prisma);

    const response = await server.inject({
      method: 'POST',
      url: '/api/v1/auth/sessions/revoke-others',
      payload: {},
    });
    expect(response.statusCode).toBe(400);
  });
});

describe('POST /api/v1/auth/sessions/revoke-all', () => {
  it('revokes every active session of the caller', async () => {
    const { prisma, refreshToken } = createPrismaDouble();
    const server = await buildApp(prisma);

    const response = await server.inject({ method: 'POST', url: '/api/v1/auth/sessions/revoke-all' });
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.payload)).toEqual({ revoked: true, revokedCount: 2 });
    expect(refreshToken.updateMany).toHaveBeenCalledWith({
      where: { userId: USER_ID, revoked: false },
      data: { revoked: true },
    });
  });
});
