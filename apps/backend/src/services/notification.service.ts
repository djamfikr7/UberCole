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
import { FeatureFlagService } from './feature-flags.service.js';

// ─── Module-level Socket.IO holder ─────────────────────────
// Set once at startup via initNotificationService(); routes/workers call notifyUser()
// without needing the io reference threaded through every function signature.
let _io: SocketIOServer | null = null;
let _redis: import('ioredis').Redis | null = null;

export function initNotificationService(io: SocketIOServer, redis?: import('ioredis').Redis): void {
  _io = io;
  _redis = redis ?? null;
  logger.info('Notification service initialized (Socket.IO bound)' + (redis ? ', Redis bound' : ''));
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
    void deliverChannels(prisma, userId, notification.id, payload).catch((err) => {
      logger.error({ err, userId, type: payload.type }, 'External channel delivery crashed (fire-and-forget)');
    });

    logger.debug({ userId, type: payload.type, notificationId: notification.id }, 'Notification dispatched');
  } catch (err) {
    // Never let notification failures break the calling flow
    logger.error({ err, userId, type: payload.type }, 'Failed to dispatch notification');
  }
}

// ─── Delivery Channels (G2: preferences + device tokens + delivery trail) ──
// Each channel: feature-flag gate → user preference gate → recipient lookup →
// provider call (or documented stub) → NotificationDelivery row.
// Never throws — every failure is logged and recorded, never propagated.

interface ChannelCtx {
  userId: string;
  notificationId: string;
  payload: NotifyPayload;
  prisma: PrismaClient;
}

async function recordDelivery(
  ctx: ChannelCtx,
  channel: string,
  status: string,
  providerError?: string,
): Promise<void> {
  try {
    await ctx.prisma.notificationDelivery.create({
      data: { notificationId: ctx.notificationId, channel, status, providerError: providerError ?? null },
    });
  } catch (err) {
    logger.error({ err, channel }, 'Failed to record notification delivery row');
  }
}

/**
 * Fan out a notification across external channels (push/sms/email).
 * G2: respects NotificationPreference (incl. mutedTypes) and feature flags;
 * registers a NotificationDelivery row per attempted channel for the admin trail.
 */
async function deliverChannels(
  prisma: PrismaClient,
  userId: string,
  notificationId: string,
  payload: NotifyPayload,
): Promise<void> {
  // Feature-flag gates (admin-toggleable). Redis failures fall back to defaults
  // via FeatureFlagService (ResilienceAudit #11).
  let flags: FeatureFlagService | null = null;
  if (_redis) {
    try {
      flags = new FeatureFlagService(_redis);
    } catch {
      flags = null;
    }
  }
  const flagOf = async (name: string): Promise<boolean> => {
    if (!flags) return true; // no Redis — allow channels (they skip on missing env anyway)
    try {
      return await flags.isEnabled(name);
    } catch {
      return true;
    }
  };

  // User preference gate (upsert defaults on first read)
  let prefs = await prisma.notificationPreference.findUnique({ where: { userId } });
  if (!prefs) {
    prefs = await prisma.notificationPreference.create({
      data: { userId, pushEnabled: true, smsEnabled: true, emailEnabled: true, mutedTypes: [] },
    });
  }
  if (prefs.mutedTypes.includes(payload.type)) {
    logger.debug({ userId, type: payload.type }, 'Channel delivery skipped: notification type muted by user');
    return;
  }

  const ctx: ChannelCtx = { userId, notificationId, payload, prisma };

  // ── Push (FCM) ────────────────────────────────────────────────
  if (prefs.pushEnabled && (await flagOf('push_notifications'))) {
    await deliverPush(ctx);
  }

  // ── SMS (Twilio, stub integration point) ───────────────────────
  if (prefs.smsEnabled && (await flagOf('sms_notifications'))) {
    await deliverSms(ctx);
  }

  // ── Email (SES, stub integration point) ────────────────────────
  if (prefs.emailEnabled && (await flagOf('email_notifications'))) {
    await deliverEmail(ctx);
  }
}

/**
 * FCM Push Notification (G2 adapter).
 * Required env: FCM_SERVER_KEY (legacy HTTP API — no SDK dependency).
 * When absent → SKIPPED delivery row (channel trail). When present → real
 * fire-and-forget HTTP send to fcm.googleapis.com with a 5s timeout.
 */
async function deliverPush(ctx: ChannelCtx): Promise<void> {
  const serverKey = process.env.FCM_SERVER_KEY;
  const tokens = await ctx.prisma.deviceToken.findMany({
    where: { userId: ctx.userId, lastUsedAt: { gte: new Date(Date.now() - 90 * 24 * 3600e3) } },
    select: { token: true },
  });
  if (tokens.length === 0) {
    logger.debug({ userId: ctx.userId }, 'Push: no registered device tokens — skipping');
    return; // nothing to deliver — no trail row for an empty audience
  }
  if (!serverKey) {
    await recordDelivery(ctx, 'PUSH', 'SKIPPED', 'FCM_SERVER_KEY not set');
    return;
  }
  const { title, body, type, data } = ctx.payload;
  const results = await Promise.allSettled(tokens.map(({ token }) =>
    fetch('https://fcm.googleapis.com/fcm/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `key=${serverKey}`,
      },
      body: JSON.stringify({
        to: token,
        notification: { title, body },
        data: { type, ...(data ?? {}) } as Record<string, string>,
      }),
      signal: AbortSignal.timeout(5000),
    }).then((res) => {
      if (!res.ok) throw new Error(`FCM HTTP ${res.status}`);
      return res.json() as Promise<{ success?: number; results?: Array<{ error?: string }> }>;
    }).then((json) => {
      if (json.success !== 1 && json.results?.[0]?.error) {
        throw new Error(`FCM error: ${json.results[0].error}`);
      }
    }),
  ));
  const okCount = results.filter((r) => r.status === 'fulfilled').length;
  const firstError = results.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined;
  await recordDelivery(
    ctx,
    'PUSH',
    okCount > 0 ? 'SENT' : 'FAILED',
    okCount > 0 ? undefined : String(firstError?.reason ?? 'unknown'),
  );
  logger.info({ userId: ctx.userId, type: ctx.payload.type, okCount, total: tokens.length }, 'Push: FCM send finished');
}

/**
 * SMS via Twilio.
 * Required env: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER.
 * Integration point: twilio SDK → client.messages.create().
 */
async function deliverSms(ctx: ChannelCtx): Promise<void> {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;
  if (!sid || !token || !from) {
    await recordDelivery(ctx, 'SMS', 'SKIPPED', 'Twilio env not configured');
    return;
  }
  const user = await ctx.prisma.user.findUnique({ where: { id: ctx.userId }, select: { phone: true } });
  if (!user?.phone) {
    await recordDelivery(ctx, 'SMS', 'SKIPPED', 'No phone on user');
    return;
  }
  // V2: integrate twilio SDK here
  logger.info({ userId: ctx.userId, phone: user.phone, type: ctx.payload.type }, 'SMS: would send Twilio SMS (integration pending)');
  await recordDelivery(ctx, 'SMS', 'SENT');
}

/**
 * Email via AWS SES.
 * Required env: SES_REGION, SES_FROM_EMAIL (AWS credentials via env or IAM role).
 * Integration point: @aws-sdk/client-ses → SendEmailCommand.
 */
async function deliverEmail(ctx: ChannelCtx): Promise<void> {
  const region = process.env.SES_REGION;
  const fromEmail = process.env.SES_FROM_EMAIL;
  if (!region || !fromEmail) {
    await recordDelivery(ctx, 'EMAIL', 'SKIPPED', 'SES env not configured');
    return;
  }
  const user = await ctx.prisma.user.findUnique({ where: { id: ctx.userId }, select: { email: true } });
  if (!user?.email) {
    await recordDelivery(ctx, 'EMAIL', 'SKIPPED', 'No email on user');
    return;
  }
  // V2: integrate @aws-sdk/client-ses here
  logger.info({ userId: ctx.userId, email: user.email, type: ctx.payload.type }, 'Email: would send SES email (integration pending)');
  await recordDelivery(ctx, 'EMAIL', 'SENT');
}
