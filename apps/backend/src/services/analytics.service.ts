/**
 * analytics.service.ts — G3 Analytics Ingestion
 *
 * Lightweight server-side event recorder + client ingest helper.
 * Writes AnalyticsEvent rows; fire-and-forget (never breaks the caller).
 */

import type { PrismaClient, Prisma } from '@prisma/client';

export interface TrackEventInput {
  userId?: string | null;
  eventType: string;
  eventData?: Record<string, unknown>;
  platform?: string | null;
  userAgent?: string | null;
  ipAddress?: string | null;
}

/**
 * Record a single analytics event. Never throws — callers (auth, trips,
 * settlements, …) must never be disrupted by telemetry failures.
 */
export async function recordAnalytics(
  prisma: PrismaClient,
  input: TrackEventInput,
): Promise<void> {
  try {
    await prisma.analyticsEvent.create({
      data: {
        userId: input.userId ?? null,
        eventType: input.eventType,
        eventData: (input.eventData ?? {}) as Prisma.InputJsonValue,
        platform: input.platform ?? null,
        userAgent: input.userAgent ?? null,
        ipAddress: input.ipAddress ?? null,
      },
    });
  } catch (err) {
    // Telemetry must never crash the calling flow
    // eslint-disable-next-line no-console
    console.warn('analytics: failed to record event', err);
  }
}

/** Fire-and-forget wrapper for hot paths. */
export function trackEvent(
  prisma: PrismaClient,
  input: TrackEventInput,
): void {
  void recordAnalytics(prisma, input).catch(() => {
    // already logged inside recordAnalytics
  });
}
