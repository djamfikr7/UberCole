-- Scheduled rides are not in-flight trips (audit 2026-12-26 T-05).
--
-- `20261225000000_state_flow_invariants` created `Trip_one_active_rider_idx`
-- over REQUESTED..IN_PROGRESS *including* SCHEDULED, so one future booking
-- blocked every immediate request and a second scheduled ride. That migration
-- is already applied in production, so the fix ships as its own migration:
-- rebuild the index without SCHEDULED and give scheduled rides their own
-- one-per-rider slot.
--
-- Safe to re-run: the pre-check only raises on real duplicates, and every
-- index statement is idempotent.

DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM "Trip"
    WHERE status IN ('REQUESTED','MATCHING','MATCHED','DRIVER_ARRIVING','ARRIVED','IN_PROGRESS')
    GROUP BY "riderId" HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Scheduled-ride index split blocked: duplicate in-flight trips exist for a rider. Run `npm run predeploy:reconcile` first.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "Trip"
    WHERE status = 'SCHEDULED'
    GROUP BY "riderId" HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Scheduled-ride index split blocked: a rider has more than one SCHEDULED trip. Run `npm run predeploy:reconcile` first.';
  END IF;
END $$;

-- One live (non-scheduled) trip per rider.
DROP INDEX IF EXISTS "Trip_one_active_rider_idx";
CREATE UNIQUE INDEX "Trip_one_active_rider_idx"
  ON "Trip"("riderId")
  WHERE status IN ('REQUESTED','MATCHING','MATCHED','DRIVER_ARRIVING','ARRIVED','IN_PROGRESS');

-- At most one upcoming scheduled trip per rider, independent of live trips.
CREATE UNIQUE INDEX IF NOT EXISTS "Trip_one_scheduled_rider_idx"
  ON "Trip"("riderId")
  WHERE status = 'SCHEDULED';
