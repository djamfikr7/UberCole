#!/usr/bin/env bash
# staging-hygiene.sh — one-shot cleanup for audit 2026-09-16 F1/F2/F6.
#
#  1. Backs up doomed rows into backup_20260916_* tables (restorable).
#  2. Cancels the stale Sep-5 MATCHED trip + Sep-3 unassigned delivery.
#  3. Deletes the Aug-4 bulk-event junk: 49,796 NO_DRIVER_FOUND trips and
#     their NO_DRIVER_FOUND notifications.
#  4. Marks the out-of-band `merchant_role` migration finished so future
#     `prisma migrate deploy` runs don't refuse (schema already has it).
#
# Usage: PGPASSWORD=... STAGING_DSN="postgresql://user@host:port/db" bash scripts/staging-hygiene.sh
set -euo pipefail
DSN="${STAGING_DSN:-postgresql://ubercole:ubercole_stg_pw@localhost:5433/ubercole_staging}"
export PGPASSWORD="${PGPASSWORD:-ubercole_stg_pw}"
PSQL="psql -h localhost -p 5433 -U ubercole -d ubercole_staging -t -A"

echo "=== BEFORE ==="
$PSQL -c "SELECT 'trips_total=' || count(*) FROM \"Trip\";"
$PSQL -c "SELECT 'no_driver=' || count(*) FROM \"Trip\" WHERE status='NO_DRIVER_FOUND';"
$PSQL -c "SELECT 'stale_active=' || count(*) FROM \"Trip\" WHERE status IN ('REQUESTED','MATCHING','SCHEDULED','MATCHED','DRIVER_ARRIVING','ARRIVED','IN_PROGRESS') AND \"requestedAt\" < now() - interval '24 hours';"
$PSQL -c "SELECT 'notifications=' || count(*) FROM \"Notification\";"
$PSQL -c "SELECT 'migrations_unfinished=' || count(*) FROM _prisma_migrations WHERE finished_at IS NULL;"

echo "=== BACKUP ==="
$PSQL -c 'DROP TABLE IF EXISTS backup_20260916_no_driver_trips;'
$PSQL -c 'CREATE TABLE backup_20260916_no_driver_trips AS SELECT * FROM "Trip" WHERE status='"'"'NO_DRIVER_FOUND'"'"' AND "requestedAt" < '"'"'2026-08-10'"'"';'
$PSQL -c 'DROP TABLE IF EXISTS backup_20260916_no_driver_notifications;'
$PSQL -c "CREATE TABLE backup_20260916_no_driver_notifications AS SELECT * FROM \"Notification\" WHERE type='NO_DRIVER_FOUND' AND \"createdAt\" < '2026-08-10';"
$PSQL -c "SELECT 'backed_trips=' || count(*) FROM backup_20260916_no_driver_trips;"
$PSQL -c "SELECT 'backed_notifs=' || count(*) FROM backup_20260916_no_driver_notifications;"

echo "=== CANCEL STALE ROWS ==="
$PSQL -c "UPDATE \"Trip\" SET status='CANCELLED_BY_SYSTEM', \"cancelledAt\"=now(), \"cancelReason\"='STALE_AUTO_CANCEL' WHERE status IN ('REQUESTED','MATCHING','SCHEDULED','MATCHED','DRIVER_ARRIVING','ARRIVED','IN_PROGRESS') AND \"requestedAt\" < now() - interval '24 hours' AND NOT (status='SCHEDULED' AND \"scheduledFor\" >= now());"
$PSQL -c "UPDATE \"Delivery\" SET status='CANCELLED' WHERE status='REQUESTED' AND \"createdAt\" < now() - interval '24 hours';"

echo "=== PURGE BULK JUNK ==="
$PSQL -c "DELETE FROM \"Notification\" WHERE type='NO_DRIVER_FOUND' AND \"createdAt\" < '2026-08-10';"
$PSQL -c "DELETE FROM \"Trip\" WHERE status='NO_DRIVER_FOUND' AND \"requestedAt\" < '2026-08-10';"

echo "=== RESOLVE MIGRATION RECORD ==="
$PSQL -c "UPDATE _prisma_migrations SET finished_at=now(), applied_steps_count=1 WHERE migration_name='20260809122151_merchant_role' AND finished_at IS NULL;"

echo "=== AFTER ==="
$PSQL -c "SELECT 'trips_total=' || count(*) FROM \"Trip\";"
$PSQL -c "SELECT 'no_driver=' || count(*) FROM \"Trip\" WHERE status='NO_DRIVER_FOUND';"
$PSQL -c "SELECT 'stale_active=' || count(*) FROM \"Trip\" WHERE status IN ('REQUESTED','MATCHING','SCHEDULED','MATCHED','DRIVER_ARRIVING','ARRIVED','IN_PROGRESS') AND \"requestedAt\" < now() - interval '24 hours';"
$PSQL -c "SELECT 'notifications=' || count(*) FROM \"Notification\";"
$PSQL -c "SELECT 'migrations_unfinished=' || count(*) FROM _prisma_migrations WHERE finished_at IS NULL;"
echo "DONE"
