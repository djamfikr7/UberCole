/**
 * UberCole Auth Routes Integration Test
 * 
 * Tests: register, login, refresh, logout, me
 * Runs against ephemeral test DB (should be CI Provisioned)
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import jwt from '@fastify/jwt';
import cors from '@fastify/cors';
import { authRoutes } from '../../src/routes/auth.routes.js';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.TEST_DATABASE_URL || 'postgresql://ubercole:ubercole@localhost:5432/ubercole_test' } },
} as any);

let app: FastifyInstance;

beforeAll(async () => {
  app = Fastify();
  await app.register(cors);
  await app.register(jwt, { secret: 'test-secret' });
  app.decorate('prisma', prisma);
  app.decorate('jwtRefreshSecret', 'test-refresh-secret');
  // Stub authenticate preHandler so protected routes (e.g. /logout) can register.
  // The tests below only exercise public endpoints (register/login/refresh).
  app.decorate('authenticate', async () => {});
  await app.register(authRoutes, { prefix: '/api/v1/auth' });
  await app.ready();

  // Clean ALL test users so re-runs are isolated. Tests register users by
  // `@test.com` email domain and by a fixed phone number; deleting only a
  // `testuser*` prefix leaves the phone user and `*-test@test.com` users
  // behind, which then 409 on re-register and cascade into refresh failures.
  await prisma.user.deleteMany({
    where: {
      OR: [{ email: { endsWith: '@test.com' } }, { phone: '+213555555555' }],
    },
  });
});

afterAll(async () => {
  await prisma.user.deleteMany({
    where: {
      OR: [{ email: { endsWith: '@test.com' } }, { phone: '+213555555555' }],
    },
  });
  await app.close();
  await prisma.$disconnect();
});

describe('POST /api/v1/auth/register', () => {
  it('registers a new rider with email+password', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { email: 'testuser1@test.com', password: 'Test12345!', fullName: 'Test User 1' },
    });
    const body = JSON.parse(res.payload);

    expect(res.statusCode).toBe(201);
    expect(body.user).toBeDefined();
    expect(body.user.email).toBe('testuser1@test.com');
    expect(body.user.fullName).toBe('Test User 1');
    expect(body.accessToken).toBeTruthy();
    expect(body.refreshToken).toBeTruthy();
  });

  it('registers a new rider with phone+password', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { phone: '+213555555555', password: 'Test12345!', fullName: 'Phone User' },
    });
    expect(res.statusCode).toBe(201);
    expect(JSON.parse(res.payload).user.phone).toBe('+213555555555');
  });

  it('rejects duplicate email', async () => {
    await app.inject({
      method: 'POST', url: '/api/v1/auth/register',
      payload: { email: 'dup@test.com', password: 'Test12345!', fullName: 'Dup User' },
    });
    const res = await app.inject({
      method: 'POST', url: '/api/v1/auth/register',
      payload: { email: 'dup@test.com', password: 'Test12345!', fullName: 'Dup User 2' },
    });
    expect(res.statusCode).toBe(409);
  });

  it('rejects short password', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/v1/auth/register',
      payload: { email: 'shortpw@test.com', password: '123', fullName: 'Short PW' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('rejects without email or phone', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/v1/auth/register',
      payload: { password: 'Test12345!', fullName: 'No Contact' },
    });
    expect(res.statusCode).toBe(400);
  });
});

describe('POST /api/v1/auth/login', () => {
  it('logs in successfully with correct password', async () => {
    await app.inject({
      method: 'POST', url: '/api/v1/auth/register',
      payload: { email: 'login-test@test.com', password: 'Test12345!', fullName: 'Login Test' },
    });
    const res = await app.inject({
      method: 'POST', url: '/api/v1/auth/login',
      payload: { email: 'login-test@test.com', password: 'Test12345!' },
    });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.payload).accessToken).toBeTruthy();
  });

  it('rejects wrong password', async () => {
    await app.inject({
      method: 'POST', url: '/api/v1/auth/register',
      payload: { email: 'login-wrong@test.com', password: 'Correct12345!', fullName: 'Wrong PW' },
    });
    const res = await app.inject({
      method: 'POST', url: '/api/v1/auth/login',
      payload: { email: 'login-wrong@test.com', password: 'Incorrect12345!' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('rejects unknown email', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/v1/auth/login',
      payload: { email: 'nonexistent@test.com', password: 'Whatever12345!' },
    });
    expect(res.statusCode).toBe(401);
  });
});

describe('POST /api/v1/auth/refresh', () => {
  it('issues new access token on valid refresh', async () => {
    const reg = await app.inject({
      method: 'POST', url: '/api/v1/auth/register',
      payload: { email: 'refresh-test@test.com', password: 'Test12345!', fullName: 'Refresh Test' },
    });
    const { refreshToken } = JSON.parse(reg.payload);
    const res = await app.inject({
      method: 'POST', url: '/api/v1/auth/refresh',
      payload: { refreshToken },
    });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.payload).accessToken).toBeTruthy();
  });

  it('revokes old refresh token after rotation', async () => {
    const reg = await app.inject({
      method: 'POST', url: '/api/v1/auth/register',
      payload: { email: 'rotate-test@test.com', password: 'Test12345!', fullName: 'Rotate Test' },
    });
    const { refreshToken } = JSON.parse(reg.payload);
    await app.inject({ method: 'POST', url: '/api/v1/auth/refresh', payload: { refreshToken } });
    const replay = await app.inject({
      method: 'POST', url: '/api/v1/auth/refresh',
      payload: { refreshToken }, // old
    });
    expect(replay.statusCode).toBe(401);
  });
});
