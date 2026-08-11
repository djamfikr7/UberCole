/**
 * UberCole Notification Service
 *
 * Central notification dispatcher. Every domain event that should reach a user
 * flows through `notifyUser()`, which:
 *   1. Persists an in-app Notification row (Prisma)
 *   2. Pushes a realtime `notification:new` event via Socket.IO (room `user:{userId}`)
 *   3. Fans-out to external delivery channels (FCM push, SMS via Twilio, email via SES)
 *      — each channel is a graceful stub that logs-and-skips when its env config is absent,
 *        so the system works fully in local dev with zero external dependencies.
 *
 * Notification types (convention: SCREAMING_SNAKE):
 *   RIDE_MATCHED, NO_DRIVER_FOUND, TRIP_COMPLETED, TRIP_CANCELLED,
 *   PAYMENT_CONFIRMED, TOPUP_CONFIRMED, TOPUP_REJECTED, SYSTEM
 */

import type { Server as SocketIOServer } from 'socket.io';
import type { PrismaClient, Prisma } from '@prisma/client';
import { logger } from '../utils/logger.js';

// ─── Module-level Socket.IO holder ─────────────────────────
// Set once at startup via initNotificationService(); routes/workers call notifyUser()
// without needing the io reference threaded through every function signature.
let _io: SocketIOServer | null = null;

export function initNotificationService(io: SocketIOServer): void {
  _io = io;
  logger.info('Notification service initialized (Socket.IO bound)');
}

// ─── Public API ────────────────────────────────────────────

export interface NotifyPayload {
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

/**
 * Create + deliver a notification to a single user.
 * Never throws — delivery failures are logged and swallowed so callers
 * (trip lifecycle, payment confirm, etc.) are never disrupted.
 */
export async function notifyUser(
  prisma: PrismaClient,
  userId: string,
  payload: NotifyPayload,
): Promise<void> {
  try {
    // 1. Persist in-app notification
    const notification = await prisma.notification.create({
      data: {
        userId,
        type: payload.type,
        title: payload.title,
        body: payload.body,
        data: (payload.data ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });

    // 2. Realtime push via Socket.IO (if connected)
    if (_io) {
      _io.to(`user:${userId}`).emit('notification:new', {
        id: notification.id,
        type: notification.type,
        title: notification.title,
        body: notification.body,
        data: notification.data,
        createdAt: notification.createdAt,
      });
    }

    // 3. External delivery channels (fire-and-forget, graceful skip)
    // Each channel can reject (e.g. a prisma lookup) — always attach .catch()
    // so a failed delivery can never surface as an unhandled rejection and
    // crash the process (ResilienceAudit #4).
    void deliverPush(userId, payload).catch((err) => {
      logger.warn({ err, userId, type: payload.type }, 'Push delivery failed (fire-and-forget)');
    });
    void deliverSms(userId, payload, prisma).catch((err) => {
      logger.warn({ err, userId, type: payload.type }, 'SMS delivery failed (fire-and-forget)');
    });
    void deliverEmail(userId, payload, prisma).catch((err) => {
      logger.warn({ err, userId, type: payload.type }, 'Email delivery failed (fire-and-forget)');
    });

    logger.debug({ userId, type: payload.type, notificationId: notification.id }, 'Notification dispatched');
  } catch (err) {
    // Never let notification failures break the calling flow
    logger.error({ err, userId, type: payload.type }, 'Failed to dispatch notification');
  }
}

// ─── Delivery Channel Stubs ────────────────────────────────
// Each channel checks for required env config. When absent (local dev / CI),
// it logs at debug level and returns immediately. When configured, it would
// call the respective provider SDK. No external deps are added — the actual
// HTTP calls are left as documented integration points for V2.

/**
 * FCM Push Notification.
 * Required env: FCM_SERVER_KEY (or FCM_PROJECT_ID for service-account auth).
 * Integration point: firebase-admin SDK → admin.messaging().send().
 */
async function deliverPush(userId: string, payload: NotifyPayload): Promise<void> {
  const serverKey = process.env.FCM_SERVER_KEY;
  if (!serverKey) {
    logger.debug({ userId }, 'Push: FCM_SERVER_KEY not set — skipping push delivery');
    return;
  }
  // V2: integrate firebase-admin here
  logger.info({ userId, type: payload.type }, 'Push: would send FCM push (integration pending)');
}

/**
 * SMS via Twilio.
 * Required env: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER.
 * Integration point: twilio SDK → client.messages.create().
 */
async function deliverSms(userId: string, payload: NotifyPayload, prisma: PrismaClient): Promise<void> {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;
  if (!sid || !token || !from) {
    logger.debug({ userId }, 'SMS: Twilio env not configured — skipping SMS delivery');
    return;
  }
  // Look up user phone
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { phone: true } });
  if (!user?.phone) {
    logger.debug({ userId }, 'SMS: user has no phone number — skipping');
    return;
  }
  // V2: integrate twilio SDK here
  logger.info({ userId, phone: user.phone, type: payload.type }, 'SMS: would send Twilio SMS (integration pending)');
}

/**
 * Email via AWS SES.
 * Required env: SES_REGION, SES_FROM_EMAIL (AWS credentials via env or IAM role).
 * Integration point: @aws-sdk/client-ses → SendEmailCommand.
 */
async function deliverEmail(userId: string, payload: NotifyPayload, prisma: PrismaClient): Promise<void> {
  const region = process.env.SES_REGION;
  const fromEmail = process.env.SES_FROM_EMAIL;
  if (!region || !fromEmail) {
    logger.debug({ userId }, 'Email: SES env not configured — skipping email delivery');
    return;
  }
  // Look up user email
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
  if (!user?.email) {
    logger.debug({ userId }, 'Email: user has no email — skipping');
    return;
  }
  // V2: integrate @aws-sdk/client-ses here
  logger.info({ userId, email: user.email, type: payload.type }, 'Email: would send SES email (integration pending)');
}
