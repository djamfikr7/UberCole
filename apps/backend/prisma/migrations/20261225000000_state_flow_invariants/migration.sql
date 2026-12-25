-- State-flow invariants (audit 2026-12-25 S01/S02/S04)
-- Fail with an actionable message before building partial unique indexes.
-- Existing rows are intentionally left untouched; operators must reconcile the
-- duplicate active assignments explicitly before retrying this migration.
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM "Trip"
    WHERE status IN ('REQUESTED','MATCHING','SCHEDULED','MATCHED','DRIVER_ARRIVING','ARRIVED','IN_PROGRESS')
    GROUP BY "riderId" HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'State-flow migration blocked: duplicate active trips exist for a rider. Reconcile those rows, then rerun.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "Trip"
    WHERE "driverId" IS NOT NULL AND status IN ('MATCHED','DRIVER_ARRIVING','ARRIVED','IN_PROGRESS')
    GROUP BY "driverId" HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'State-flow migration blocked: a driver has multiple active assigned trips. Reconcile those rows, then rerun.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "Rating"
    GROUP BY "tripId", "fromUserId" HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'State-flow migration blocked: duplicate ratings exist for a trip and user. Reconcile those rows, then rerun.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "SOSEvent"
    WHERE status = 'OPEN'
    GROUP BY "userId", COALESCE("tripId", '') HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'State-flow migration blocked: duplicate OPEN SOS events exist for a user/trip. Reconcile those rows, then rerun.';
  END IF;
END $$;

-- At most one OPEN SOS per user and optional trip, including trip-less alerts.
CREATE UNIQUE INDEX IF NOT EXISTS "SOSEvent_one_open_user_trip_idx"
  ON "SOSEvent" ("userId", COALESCE("tripId", ''))
  WHERE status = 'OPEN';

-- One active trip per rider (includes all non-terminal statuses).
CREATE UNIQUE INDEX IF NOT EXISTS "Trip_one_active_rider_idx"
  ON "Trip"("riderId")
  WHERE status IN ('REQUESTED','MATCHING','SCHEDULED','MATCHED','DRIVER_ARRIVING','ARRIVED','IN_PROGRESS');

-- One active trip per driver (MATCHING excluded so offers never lock a driver
-- before accept; MATCHED..IN_PROGRESS lock the driver).
CREATE UNIQUE INDEX IF NOT EXISTS "Trip_one_active_driver_idx"
  ON "Trip"("driverId")
  WHERE "driverId" IS NOT NULL AND status IN ('MATCHED','DRIVER_ARRIVING','ARRIVED','IN_PROGRESS');

-- At most one rating per user per trip.
CREATE UNIQUE INDEX IF NOT EXISTS "Rating_trip_from_unique"
  ON "Rating"("tripId", "fromUserId");

-- Append-only trip state transition audit log.
CREATE TABLE IF NOT EXISTS "TripEvent" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "fromStatus" TEXT NOT NULL,
    "toStatus" TEXT NOT NULL,
    "actorRole" TEXT,
    "actorId" TEXT,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TripEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "TripEvent_tripId_createdAt_idx"
  ON "TripEvent"("tripId", "createdAt");

DO $$ BEGIN
    ALTER TABLE "TripEvent" ADD CONSTRAINT "TripEvent_tripId_fkey"
      FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
