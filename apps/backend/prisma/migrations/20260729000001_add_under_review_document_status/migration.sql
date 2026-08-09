-- Reconstructed from live database (parallel checkout migration record):
-- Add UNDER_REVIEW to DocumentStatus (document re-review workflow).
ALTER TYPE "DocumentStatus" ADD VALUE 'UNDER_REVIEW';
