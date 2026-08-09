-- ADOPTION migration: tables created in the live database by a parallel
-- checkout via `prisma db push` with NO migration records. Adopted here so
-- this workspace's schema is the superset and migrate dev sees no drift.
-- The live database ALREADY contains these objects — record via
-- `prisma migrate resolve --applied` (do not apply).

CREATE TABLE "DeviceToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "platform" TEXT NOT NULL DEFAULT 'ANDROID',
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DeviceToken_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DriverQuest" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "targetTrips" INTEGER NOT NULL,
    "bonusAmount" DECIMAL(12,2) NOT NULL,
    "validFrom" TIMESTAMP(3) NOT NULL,
    "validTo" TIMESTAMP(3) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "minRating" DOUBLE PRECISION,
    "applicableVehicleTypes" "VehicleType"[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "DriverQuest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DriverQuestProgress" (
    "id" TEXT NOT NULL,
    "questId" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "completedTrips" INTEGER NOT NULL DEFAULT 0,
    "isCompleted" BOOLEAN NOT NULL DEFAULT false,
    "bonusPaid" BOOLEAN NOT NULL DEFAULT false,
    "bonusPaidAt" TIMESTAMP(3),
    "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "DriverQuestProgress_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DriverSubscription" (
    "id" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "tier" TEXT NOT NULL DEFAULT 'PRO',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "monthlyFee" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "autoRenew" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "DriverSubscription_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "DriverProfile" ADD COLUMN "outstandingPlatformFee" DECIMAL(12,2) NOT NULL DEFAULT 0;
ALTER TABLE "DriverProfile" ADD COLUMN "feeDeadline" TIMESTAMP(3);

CREATE UNIQUE INDEX "DeviceToken_token_key" ON "DeviceToken"("token");
CREATE INDEX "DeviceToken_userId_idx" ON "DeviceToken"("userId");
CREATE INDEX "DriverQuest_isActive_validFrom_validTo_idx" ON "DriverQuest"("isActive", "validFrom", "validTo");
CREATE INDEX "DriverQuestProgress_driverId_isCompleted_idx" ON "DriverQuestProgress"("driverId", "isCompleted");
CREATE UNIQUE INDEX "DriverQuestProgress_questId_driverId_key" ON "DriverQuestProgress"("questId", "driverId");
CREATE UNIQUE INDEX "DriverSubscription_driverId_key" ON "DriverSubscription"("driverId");
CREATE INDEX "DriverSubscription_status_expiresAt_idx" ON "DriverSubscription"("status", "expiresAt");

ALTER TABLE "DeviceToken" ADD CONSTRAINT "DeviceToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DriverQuestProgress" ADD CONSTRAINT "DriverQuestProgress_questId_fkey" FOREIGN KEY ("questId") REFERENCES "DriverQuest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DriverQuestProgress" ADD CONSTRAINT "DriverQuestProgress_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "DriverProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DriverSubscription" ADD CONSTRAINT "DriverSubscription_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "DriverProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
