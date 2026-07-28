-- CreateEnum
CREATE TYPE "SuspensionType" AS ENUM ('TEMPORARY', 'PERMANENT');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "DriverStatus" ADD VALUE 'SUSPENDED_TEMPORARY';
ALTER TYPE "DriverStatus" ADD VALUE 'SUSPENDED_PERMANENT';

-- AlterEnum
BEGIN;
CREATE TYPE "PaymentMethod_new" AS ENUM ('CASH', 'WALLET');
ALTER TABLE "public"."Trip" ALTER COLUMN "paymentMethod" DROP DEFAULT;
ALTER TABLE "Trip" ALTER COLUMN "paymentMethod" TYPE "PaymentMethod_new" USING ("paymentMethod"::text::"PaymentMethod_new");
ALTER TABLE "Payment" ALTER COLUMN "method" TYPE "PaymentMethod_new" USING ("method"::text::"PaymentMethod_new");
ALTER TYPE "PaymentMethod" RENAME TO "PaymentMethod_old";
ALTER TYPE "PaymentMethod_new" RENAME TO "PaymentMethod";
DROP TYPE "public"."PaymentMethod_old";
ALTER TABLE "Trip" ALTER COLUMN "paymentMethod" SET DEFAULT 'CASH';
COMMIT;

-- AlterTable
ALTER TABLE "DriverProfile" ADD COLUMN     "cancelledTrips30d" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "complaintCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "completedTrips30d" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lateConfirmations" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "unconfirmedPayments" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Payment" DROP COLUMN "provider",
DROP COLUMN "providerPaymentId",
DROP COLUMN "providerResponse",
ADD COLUMN     "confirmedAt" TIMESTAMP(3),
ADD COLUMN     "confirmedBy" TEXT,
ADD COLUMN     "settledAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "DriverSuspension" (
    "id" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "type" "SuspensionType" NOT NULL,
    "reason" TEXT NOT NULL,
    "triggeredBy" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "liftedAt" TIMESTAMP(3),
    "liftedBy" TEXT,
    "ratingAtSuspension" DOUBLE PRECISION,
    "complaintsAtSuspension" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DriverSuspension_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DriverSuspension_driverId_liftedAt_idx" ON "DriverSuspension"("driverId", "liftedAt");

-- CreateIndex
CREATE INDEX "DriverSuspension_type_liftedAt_idx" ON "DriverSuspension"("type", "liftedAt");

-- CreateIndex
CREATE INDEX "Payment_confirmedBy_status_idx" ON "Payment"("confirmedBy", "status");

-- AddForeignKey
ALTER TABLE "DriverSuspension" ADD CONSTRAINT "DriverSuspension_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "DriverProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
