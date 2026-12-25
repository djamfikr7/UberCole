-- AlterEnum
ALTER TYPE "TripStatus" ADD VALUE 'SCHEDULED';

-- AlterTable
ALTER TABLE "Trip" ADD COLUMN     "scheduledFor" TIMESTAMP(3);
