/**
 * pre-deploy-reconcile.ts — clears the rows that block the state-flow invariant
 * migration (`20261225000000_state_flow_invariants`, audit 2026-12-26 T-04).
 *
 * That migration RAISE EXCEPTIONs (and therefore aborts `prisma migrate deploy`)
 * when legacy data violates one of the new invariants:
 *   1. >1 live (non-SCHEDULED) trip per rider
 *   2. >1 SCHEDULED trip per rider
 *   3. >1 active assigned trip per driver
 *   4. duplicate Rating for the same (tripId, fromUserId)
 *   5. duplicate OPEN SOSEvent for the same (userId, tripId)
 *
 * This script is DRY-RUN by default and never touches a row without `--apply`.
 *
 * Usage (from apps/backend):
 *   npm run predeploy:reconcile          # report only, exit 1 if blockers exist
 *   npm run predeploy:reconcile:apply    # fix, then re-verify
 *
 * Exit codes: 0 = clean, 1 = blockers remain / found, 2 = unexpected error.
 *
 * Policy for duplicates (documented so ops can defend the choice):
 *   - live rider trips : keep the most recently updated one (the one the rider
 *                        is actually riding); cancel the rest as
 *                        CANCELLED_BY_SYSTEM + cancelReason PRE_DEPLOY_RECONCILE.
 *   - scheduled trips  : keep the soonest upcoming one; cancel the rest.
 *   - driver trips     : keep the most recently updated one; cancel the rest.
 *   - ratings          : keep the earliest, delete the rest.
 *   - OPEN SOS events  : keep the earliest, mark the rest RESOLVED.
 *
 * Every cancelled trip gets an append-only TripEvent row (same shape as the
 * runtime state machine writes) and its driver is released if now idle.
 */

import { PrismaClient, type TripStatus } from '@prisma/client';
import { releaseDriverIfIdle } from '../services/trip-state-machine.js';

const REASON = 'PRE_DEPLOY_RECONCILE';

const ACTIVE_RIDER_STATUSES: TripStatus[] = [
  'REQUESTED',
  'MATCHING',
  'MATCHED',
  'DRIVER_ARRIVING',
  'ARRIVED',
  'IN_PROGRESS',
];
const ACTIVE_DRIVER_STATUSES: TripStatus[] = [
  'MATCHED',
  'DRIVER_ARRIVING',
  'ARRIVED',
  'IN_PROGRESS',
];
const SCHEDULED_STATUSES: TripStatus[] = ['SCHEDULED'];

interface TripRow {
  id: string;
  riderId: string;
  driverId: string | null;
  status: TripStatus;
  updatedAt: Date;
  createdAt: Date;
  scheduledFor: Date | null;
}

interface Group<T> {
  key: string;
  rows: T[];
}

interface CheckResult {
  label: string;
  groups: number;
  rows: number;
}

async function loadTrips(prisma: PrismaClient, statuses: TripStatus[], requireDriver = false): Promise<TripRow[]> {
  return prisma.trip.findMany({
    where: {
      status: { in: statuses },
      ...(requireDriver ? { driverId: { not: null } } : {}),
    },
    select: {
      id: true,
      riderId: true,
      driverId: true,
      status: true,
      updatedAt: true,
      createdAt: true,
      scheduledFor: true,
    },
  });
}

function groupBy<T>(rows: T[], keyOf: (row: T) => string | null): Group<T>[] {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const key = keyOf(row);
    if (!key) continue;
    const list = map.get(key);
    if (list) list.push(row);
    else map.set(key, [row]);
  }
  return [...map.entries()]
    .filter(([, list]) => list.length > 1)
    .map(([key, list]) => ({ key, rows: list }));
}

/** Sort helper: newest `updatedAt` first (ties broken by `createdAt`). */
function newestFirst(a: TripRow, b: TripRow): number {
  return b.updatedAt.getTime() - a.updatedAt.getTime() || b.createdAt.getTime() - a.createdAt.getTime();
}

/** Sort helper: soonest `scheduledFor` first, nulls last. */
function soonestFirst(a: TripRow, b: TripRow): number {
  const at = a.scheduledFor?.getTime() ?? Number.MAX_SAFE_INTEGER;
  const bt = b.scheduledFor?.getTime() ?? Number.MAX_SAFE_INTEGER;
  return at - bt || a.createdAt.getTime() - b.createdAt.getTime();
}

async function countBlockers(prisma: PrismaClient): Promise<CheckResult[]> {
  const [activeRider, scheduledRider, activeDriver, ratings, sos] = await Promise.all([
    loadTrips(prisma, ACTIVE_RIDER_STATUSES).then((rows) => groupBy(rows, (r) => r.riderId)),
    loadTrips(prisma, SCHEDULED_STATUSES).then((rows) => groupBy(rows, (r) => r.riderId)),
    loadTrips(prisma, ACTIVE_DRIVER_STATUSES, true).then((rows) => groupBy(rows, (r) => r.driverId)),
    prisma.$queryRaw<{ n: number }[]>`
      SELECT COUNT(*)::int AS n FROM (
        SELECT "tripId", "fromUserId" FROM "Rating"
        GROUP BY "tripId", "fromUserId" HAVING COUNT(*) > 1
      ) d`,
    prisma.$queryRaw<{ n: number }[]>`
      SELECT COUNT(*)::int AS n FROM (
        SELECT "userId", COALESCE("tripId", '') FROM "SOSEvent"
        WHERE status = 'OPEN'
        GROUP BY "userId", COALESCE("tripId", '') HAVING COUNT(*) > 1
      ) d`,
  ]);

  const sum = (groups: Group<unknown>[]) => groups.reduce((acc, g) => acc + g.rows.length - 1, 0);
  return [
    { label: 'rider with >1 live trip', groups: activeRider.length, rows: sum(activeRider) },
    { label: 'rider with >1 scheduled trip', groups: scheduledRider.length, rows: sum(scheduledRider) },
    { label: 'driver with >1 active trip', groups: activeDriver.length, rows: sum(activeDriver) },
    { label: 'duplicate rating (tripId, fromUserId)', groups: ratings[0]?.n ?? 0, rows: ratings[0]?.n ?? 0 },
    { label: 'duplicate OPEN SOS (userId, tripId)', groups: sos[0]?.n ?? 0, rows: sos[0]?.n ?? 0 },
  ];
}

function printReport(title: string, results: CheckResult[]): void {
  console.log(`\n── ${title} ──`);
  for (const r of results) {
    console.log(`  ${r.label.padEnd(46)} groups=${String(r.groups).padStart(3)}  rows=${String(r.rows).padStart(3)}`);
  }
}

function totalRows(results: CheckResult[]): number {
  return results.reduce((acc, r) => acc + r.rows, 0);
}

async function cancelLoserTrips(prisma: PrismaClient, losers: TripRow[]): Promise<number> {
  if (losers.length === 0) return 0;
  const now = new Date();
  let cancelled = 0;

  for (const trip of losers) {
    // Per-trip transaction: CAS on the observed status so a trip that a live
    // process transitioned in the meantime is skipped, never double-written.
    const ok = await prisma.$transaction(async (tx) => {
      const res = await tx.trip.updateMany({
        where: { id: trip.id, status: trip.status },
        data: {
          status: 'CANCELLED_BY_SYSTEM',
          cancelledAt: now,
          cancelReason: REASON,
        },
      });
      if (res.count === 0) return false;
      await tx.tripEvent.create({
        data: {
          tripId: trip.id,
          fromStatus: trip.status,
          toStatus: 'CANCELLED_BY_SYSTEM',
          actorRole: 'SYSTEM',
          reason: REASON,
        },
      });
      return true;
    });
    if (!ok) continue;
    cancelled += 1;
    if (trip.driverId) {
      try {
        await releaseDriverIfIdle({ prisma, driverProfileId: trip.driverId, finishedTripId: trip.id });
      } catch (err) {
        console.warn(`  ! could not release driver ${trip.driverId} for trip ${trip.id}: ${(err as Error).message}`);
      }
    }
  }
  return cancelled;
}

async function applyReconciliation(prisma: PrismaClient): Promise<void> {
  // 1. Rider live duplicates — keep newest.
  const activeRiderGroups = groupBy(await loadTrips(prisma, ACTIVE_RIDER_STATUSES), (r) => r.riderId);
  for (const g of activeRiderGroups) {
    const sorted = [...g.rows].sort(newestFirst);
    const [keep, ...losers] = sorted;
    console.log(`  rider ${g.key}: keep trip ${keep.id} (${keep.status}), cancel ${losers.length} older`);
    await cancelLoserTrips(prisma, losers);
  }

  // 2. Rider scheduled duplicates — keep soonest upcoming.
  const scheduledGroups = groupBy(await loadTrips(prisma, SCHEDULED_STATUSES), (r) => r.riderId);
  for (const g of scheduledGroups) {
    const sorted = [...g.rows].sort(soonestFirst);
    const [keep, ...losers] = sorted;
    console.log(`  rider ${g.key}: keep scheduled trip ${keep.id}, cancel ${losers.length} other(s)`);
    await cancelLoserTrips(prisma, losers);
  }

  // 3. Driver active duplicates — keep newest.
  const activeDriverGroups = groupBy(await loadTrips(prisma, ACTIVE_DRIVER_STATUSES, true), (r) => r.driverId);
  for (const g of activeDriverGroups) {
    const sorted = [...g.rows].sort(newestFirst);
    const [keep, ...losers] = sorted;
    console.log(`  driver ${g.key}: keep trip ${keep.id} (${keep.status}), cancel ${losers.length} other(s)`);
    await cancelLoserTrips(prisma, losers);
  }

  // 4. Duplicate ratings — keep earliest, delete rest.
  const ratingDupes = await prisma.$queryRaw<{ tripId: string; fromUserId: string }[]>`
    SELECT "tripId", "fromUserId" FROM "Rating"
    GROUP BY "tripId", "fromUserId" HAVING COUNT(*) > 1`;
  for (const dupe of ratingDupes) {
    const rows = await prisma.rating.findMany({
      where: { tripId: dupe.tripId, fromUserId: dupe.fromUserId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true },
    });
    const losers = rows.slice(1).map((r) => r.id);
    if (losers.length === 0) continue;
    const res = await prisma.rating.deleteMany({ where: { id: { in: losers } } });
    console.log(`  rating trip=${dupe.tripId} user=${dupe.fromUserId}: deleted ${res.count} duplicate(s)`);
  }

  // 5. Duplicate OPEN SOS — keep earliest, resolve rest.
  const sosDupes = await prisma.$queryRaw<{ userId: string; tripId: string }[]>`
    SELECT "userId", COALESCE("tripId", '') AS "tripId" FROM "SOSEvent"
    WHERE status = 'OPEN'
    GROUP BY "userId", COALESCE("tripId", '') HAVING COUNT(*) > 1`;
  for (const dupe of sosDupes) {
    const rows = await prisma.sOSEvent.findMany({
      where: {
        userId: dupe.userId,
        status: 'OPEN',
        ...(dupe.tripId ? { tripId: dupe.tripId } : { tripId: null }),
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true },
    });
    const losers = rows.slice(1).map((r) => r.id);
    if (losers.length === 0) continue;
    const res = await prisma.sOSEvent.updateMany({
      where: { id: { in: losers } },
      data: { status: 'RESOLVED' },
    });
    console.log(`  SOS user=${dupe.userId} trip=${dupe.tripId || '(none)'}: resolved ${res.count} duplicate(s)`);
  }
}

async function main(): Promise<number> {
  const apply = process.argv.includes('--apply');
  const prisma = new PrismaClient();

  try {
    const before = await countBlockers(prisma);
    printReport('Migration blockers (before)', before);

    if (totalRows(before) === 0) {
      console.log('\npre-deploy reconcile: CLEAN — `prisma migrate deploy` will not be blocked by data.');
      return 0;
    }

    if (!apply) {
      console.log('\nDRY RUN — nothing was modified. Inspect the rows, then re-run with --apply.');
      console.log('  (apps/backend) npm run predeploy:reconcile:apply');
      return 1;
    }

    console.log('\nApplying reconciliation…');
    await applyReconciliation(prisma);

    const after = await countBlockers(prisma);
    printReport('Migration blockers (after)', after);

    if (totalRows(after) === 0) {
      console.log('\npre-deploy reconcile: CLEAN — safe to run `prisma migrate deploy`.');
      return 0;
    }
    console.error('\npre-deploy reconcile: blockers REMAIN — do not migrate yet.');
    return 1;
  } catch (error) {
    console.error('pre-deploy reconcile: FAILED', error);
    return 2;
  } finally {
    await prisma.$disconnect();
  }
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(err);
    process.exit(2);
  });
