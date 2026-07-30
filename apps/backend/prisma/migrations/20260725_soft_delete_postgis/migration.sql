-- Migration: Soft Delete + PostGIS Extension
-- Spec §26.5: Soft delete for GDPR compliance (data retention)
-- Spec §24.5: PostGIS for advanced geospatial queries (V2 readiness)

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

-- ─── PostGIS: Spatial column on Trip for pickup location ────
-- Enables ST_DWithin queries for analytics heatmaps (V2)
ALTER TABLE "Trip" ADD COLUMN IF NOT EXISTS "pickupGeom" geometry(Point, 4326);
CREATE INDEX IF NOT EXISTS "Trip_pickupGeom_idx" ON "Trip" USING GIST ("pickupGeom");

-- Backfill existing trips
UPDATE "Trip" SET "pickupGeom" = ST_SetSRID(ST_MakePoint("pickupLng", "pickupLat"), 4326)
WHERE "pickupGeom" IS NULL AND "pickupLat" IS NOT NULL;

-- ─── PostGIS: Spatial column on DriverProfile for location ──
ALTER TABLE "DriverProfile" ADD COLUMN IF NOT EXISTS "locationGeom" geometry(Point, 4326);
CREATE INDEX IF NOT EXISTS "DriverProfile_locationGeom_idx" ON "DriverProfile" USING GIST ("locationGeom");

-- Backfill existing driver locations
UPDATE "DriverProfile" SET "locationGeom" = ST_SetSRID(ST_MakePoint("currentLng", "currentLat"), 4326)
WHERE "locationGeom" IS NULL AND "currentLat" IS NOT NULL;
