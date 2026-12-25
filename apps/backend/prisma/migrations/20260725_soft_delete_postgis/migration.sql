-- Migration: Soft Delete + PostGIS Extension
-- Spec §26.5: Soft delete for GDPR compliance (data retention)
-- Spec §24.5: PostGIS for advanced geospatial queries (V2 readiness)
--
-- NOTE (2026-08-08 reconciliation): the original file also created raw
-- geometry columns (Trip.pickupGeom, DriverProfile.locationGeom) + GIST
-- indexes that were never represented in the Prisma datamodel. They were
-- stripped for datamodel parity; PostGIS remains enabled for future use.

-- Enable PostGIS extension (requires postgresql-16-postgis-3 package).
--
-- Made optional (2026-12-14): PostGIS is only a V2-readiness enabler today —
-- all live geo queries use Redis GEO, and no Prisma model maps a geometry
-- column. Plain PostgreSQL (common on Windows dev hosts) has no PostGIS
-- package, so a hard CREATE EXTENSION made a fresh local DB impossible to
-- provision. Where PostGIS *is* installed it is still enabled; where it is
-- not, the migration proceeds and the platform stays fully functional.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'postgis') THEN
    EXECUTE 'CREATE EXTENSION IF NOT EXISTS postgis';
    RAISE NOTICE 'PostGIS extension enabled.';
  ELSE
    RAISE NOTICE 'PostGIS extension not available on this server — continuing without it (geo queries use Redis GEO).';
  END IF;
END
$$;

-- ─── Soft Delete: Add deleted_at to core entities ───────────
-- Users (GDPR: anonymize rather than hard-delete)
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "User_deletedAt_idx" ON "User"("deletedAt");

-- Trips (retain for analytics, soft-delete on user request)
ALTER TABLE "Trip" ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3);

-- Notifications (allow user to "delete" notifications)
ALTER TABLE "Notification" ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3);

-- Saved Places (user can delete)
ALTER TABLE "SavedPlace" ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3);
