/**
 * UberCole Notification Service
 *
 * Central notification dispatcher. Every domain event that should reach a user
 * flows through `notifyUser()`, which:
 *   1. Persists an in-app Notification row (Prisma)
 *   2. Pushes a realtime `notification:new` event via Socket.IO (room `user:{userId}`)
 *   3. Fans-out to external delivery channels (FCM push, SMS via Twilio, email via SMTP or SES)
 *      — each channel records SKIPPED in the delivery trail when its env config
 *        is absent, so the system works fully in local dev with zero external
 *        dependencies and never claims an unsent delivery.
 *
 * Notification types (convention: SCREAMING_SNAKE):
 *   RIDE_MATCHED, NO_DRIVER_FOUND, TRIP_COMPLETED, TRIP_CANCELLED,
 *   PAYMENT_CONFIRMED, TOPUP_CONFIRMED, TOPUP_REJECTED, SYSTEM
 */

import type { Server as SocketIOServer } from 'socket.io';
import type { PrismaClient, Prisma } from '@prisma/client';
import { logger } from '../utils/logger.js';
import { FeatureFlagService } from './feature-flags.service.js';
import { renderEmail, sendEmail } from './email.service.js';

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

export interface NotifyOptions {
  /**
   * Email channel policy:
   *   auto  (default) honor the `email_notifications` product flag
   *   force           always send (transactional mail such as OTP)
   *   skip            never send by email (the caller sends it itself)
   */
  email?: 'auto' | 'force' | 'skip';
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
  options?: NotifyOptions,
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
    void deliverChannels(prisma, userId, notification.id, payload, options).catch((err) => {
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
// provider call → NotificationDelivery row (SKIPPED when unconfigured).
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
  options?: NotifyOptions,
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

  // ── SMS (Twilio) ───────────────────────────────────────────────
  if (prefs.smsEnabled && (await flagOf('sms_notifications'))) {
    await deliverSms(ctx);
  }

  // ── Email (SMTP locally / SES or any relay in the cloud) ───────
  const emailMode = options?.email ?? 'auto';
  if (
    prefs.emailEnabled &&
    emailMode !== 'skip' &&
    (emailMode === 'force' || (await flagOf('email_notifications')))
  ) {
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
 * SMS via Twilio REST API (real adapter).
 * Required env: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER.
 * Sends via api.twilio.com Messages.json with Basic auth; no SDK dependency.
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
  try {
    const form = new URLSearchParams({
      To: user.phone,
      From: from,
      Body: `${ctx.payload.title}: ${ctx.payload.body}`.slice(0, 1600),
    });
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 300);
      throw new Error(`Twilio HTTP ${res.status}: ${detail}`);
    }
    await recordDelivery(ctx, 'SMS', 'SENT');
    logger.info({ userId: ctx.userId, phone: user.phone, type: ctx.payload.type }, 'SMS: sent via Twilio');
  } catch (err) {
    await recordDelivery(ctx, 'SMS', 'FAILED', String((err as Error).message ?? err).slice(0, 500));
    logger.warn({ err, userId: ctx.userId }, 'SMS: Twilio send failed');
  }
}

/**
 * Email via the configured provider: SMTP (Mailpit locally, any cloud relay
 * in production) or the AWS SES API. Provider selection lives in
 * email.service.ts, so local → VPS is configuration only.
 */
async function deliverEmail(ctx: ChannelCtx): Promise<void> {
  const user = await ctx.prisma.user.findUnique({ where: { id: ctx.userId }, select: { email: true } });
  if (!user?.email) {
    await recordDelivery(ctx, 'EMAIL', 'SKIPPED', 'No email on user');
    return;
  }
  try {
    const mail = renderEmail('notification', {
      title: ctx.payload.title,
      body: ctx.payload.body,
    });
    await sendEmail({
      to: user.email,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
    });
    await recordDelivery(ctx, 'EMAIL', 'SENT');
  } catch (err) {
    const message = String((err as Error).message ?? err).slice(0, 500);
    if (message.startsWith('No email provider configured')) {
      await recordDelivery(ctx, 'EMAIL', 'SKIPPED', message);
      return;
    }
    await recordDelivery(ctx, 'EMAIL', 'FAILED', message);
    logger.warn({ err, userId: ctx.userId }, 'Email send failed');
  }
}
