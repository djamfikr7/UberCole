/**
 * notification.service.test.ts — Unit tests for the notification dispatcher.
 *
 * Tests notifyUser(): in-app persistence, Socket.IO push, graceful handling
 * when external delivery channels are unconfigured, and resilience (never throws).
 *
 * Uses mocked PrismaClient and Socket.IO — no database or external services.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { notifyUser, initNotificationService } from './notification.service.js';
import type { PrismaClient } from '@prisma/client';
import type { Server as SocketIOServer } from 'socket.io';

// ─── Mock Factory ──────────────────────────────────────────────

function createMockPrisma(): PrismaClient {
  return {
    notification: {
      create: vi.fn().mockResolvedValue({
        id: 'notif-1',
        userId: 'user-1',
        type: 'RIDE_MATCHED',
        title: 'Ride Matched',
        body: 'A driver has been matched',
        data: null,
        readAt: null,
        createdAt: new Date(),
      }),
    },
    user: {
      findUnique: vi.fn().mockResolvedValue({
        phone: '+1234567890',
        email: 'user@example.com',
      }),
    },
  } as unknown as PrismaClient;
}

function createMockIO(): SocketIOServer {
  const emitFn = vi.fn();
  return {
    to: vi.fn().mockReturnValue({ emit: emitFn }),
  } as unknown as SocketIOServer;
}

// ─── Tests ────────────────────────────────────────────────────

describe('notification.service', () => {
  let prisma: PrismaClient;
  let io: SocketIOServer;

  beforeEach(() => {
    prisma = createMockPrisma();
    io = createMockIO();

    // Ensure external delivery channels are disabled (no env vars)
    delete process.env.FCM_SERVER_KEY;
    delete process.env.TWILIO_ACCOUNT_SID;
    delete process.env.SES_REGION;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('initNotificationService', () => {
    it('binds Socket.IO instance for notification delivery', () => {
      // Should not throw
      expect(() => initNotificationService(io)).not.toThrow();
    });
  });

  describe('notifyUser', () => {
    it('persists a notification record in the database', async () => {
      initNotificationService(io);

      await notifyUser(prisma, 'user-1', {
        type: 'RIDE_MATCHED',
        title: 'Ride Matched',
        body: 'A driver has been matched to your request',
      });

      expect(prisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'user-1',
            type: 'RIDE_MATCHED',
            title: 'Ride Matched',
            body: 'A driver has been matched to your request',
          }),
        }),
      );
    });

    it('pushes notification via Socket.IO to user room', async () => {
      initNotificationService(io);

      await notifyUser(prisma, 'user-1', {
        type: 'TRIP_COMPLETED',
        title: 'Trip Complete',
        body: 'Your trip has ended',
        data: { tripId: 'trip-1' },
      });

      expect(io.to).toHaveBeenCalledWith('user:user-1');
      const toResult = (io.to as ReturnType<typeof vi.fn>).mock.results[0].value;
      expect(toResult.emit).toHaveBeenCalledWith(
        'notification:new',
        expect.objectContaining({
          id: 'notif-1',
          type: 'RIDE_MATCHED', // from mock
          title: 'Ride Matched',
        }),
      );
    });

    it('works without Socket.IO initialized (no push)', async () => {
      // Don't init IO — simulate startup race
      await expect(
        notifyUser(prisma, 'user-1', {
          type: 'SYSTEM',
          title: 'System Alert',
          body: 'Maintenance scheduled',
        }),
      ).resolves.toBeUndefined();

      expect(prisma.notification.create).toHaveBeenCalled();
    });

    it('passes data payload to notification record', async () => {
      initNotificationService(io);

      const data = { tripId: 'trip-42', fare: 12.5 };
      await notifyUser(prisma, 'user-1', {
        type: 'PAYMENT_CONFIRMED',
        title: 'Payment Confirmed',
        body: 'Cash payment confirmed by driver',
        data,
      });

      expect(prisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            data: expect.objectContaining(data),
          }),
        }),
      );
    });

    it('never throws even if Prisma create fails', async () => {
      initNotificationService(io);
      (prisma.notification.create as ReturnType<typeof vi.fn>).mockRejectedValue(
        new Error('DB connection lost'),
      );

      // Should NOT throw — notification failures are swallowed
      await expect(
        notifyUser(prisma, 'user-1', {
          type: 'SYSTEM',
          title: 'Test',
          body: 'Test body',
        }),
      ).resolves.toBeUndefined();
    });

    it('skips push delivery when FCM_SERVER_KEY is not set', async () => {
      initNotificationService(io);
      delete process.env.FCM_SERVER_KEY;

      await notifyUser(prisma, 'user-1', {
        type: 'RIDE_MATCHED',
        title: 'Match',
        body: 'Driver found',
      });

      // Socket.IO emit still called; FCM silently skipped
      expect(io.to).toHaveBeenCalled();
    });

    it('skips SMS delivery when Twilio env is not set', async () => {
      initNotificationService(io);
      delete process.env.TWILIO_ACCOUNT_SID;

      await notifyUser(prisma, 'user-1', {
        type: 'TRIP_CANCELLED',
        title: 'Cancelled',
        body: 'Trip was cancelled',
      });

      // No error thrown — SMS silently skipped
      expect(prisma.notification.create).toHaveBeenCalled();
    });

    it('skips email delivery when SES env is not set', async () => {
      initNotificationService(io);
      delete process.env.SES_REGION;

      await notifyUser(prisma, 'user-1', {
        type: 'TOPUP_CONFIRMED',
        title: 'Top-Up Confirmed',
        body: 'Your wallet has been credited',
      });

      expect(prisma.notification.create).toHaveBeenCalled();
    });
  });
});
