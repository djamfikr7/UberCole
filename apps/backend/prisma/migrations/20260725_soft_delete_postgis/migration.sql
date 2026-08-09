-- Migration: Soft Delete + PostGIS Extension
-- Spec §26.5: Soft delete for GDPR compliance (data retention)
-- Spec §24.5: PostGIS for advanced geospatial queries (V2 readiness)
--
-- NOTE (2026-08-08 reconciliation): the original file also created raw
-- geometry columns (Trip.pickupGeom, DriverProfile.locationGeom) + GIST
-- indexes that were never represented in the Prisma datamodel. They were
-- stripped for datamodel parity; PostGIS remains enabled for future use.

-- Enable PostGIS extension (requires postgresql-16-postgis-3 package)
CREATE EXTENSION IF NOT EXISTS postgis;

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
