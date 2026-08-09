-- AlterTable
ALTER TABLE "Merchant" ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'RESTAURANT';

-- AlterTable
ALTER TABLE "MerchantOrder" ADD COLUMN     "pickupWindow" JSONB,
ADD COLUMN     "slotId" TEXT;

-- CreateTable
CREATE TABLE "MerchantSlot" (
    "id" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "startMin" INTEGER NOT NULL,
    "endMin" INTEGER NOT NULL,
    "capacity" INTEGER NOT NULL DEFAULT 20,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "MerchantSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CallSession" (
    "id" TEXT NOT NULL,
    "tripId" TEXT,
    "callerId" TEXT NOT NULL,
    "calleeId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'RINGING',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "durationSec" INTEGER,
    "recordingPath" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CallSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SOSEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tripId" TEXT,
    "type" TEXT NOT NULL DEFAULT 'SOS',
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "note" TEXT,
    "acknowledgedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SOSEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoyaltyTier" (
    "id" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "tier" TEXT NOT NULL,
    "minRating" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "minTrips30d" INTEGER NOT NULL DEFAULT 0,
    "minSpend30d" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "feeReductionPct" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "maxTripDistanceKm" INTEGER NOT NULL DEFAULT 200,
    "heatmapAccess" BOOLEAN NOT NULL DEFAULT false,
    "rewardPct" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "LoyaltyTier_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MerchantSlot_merchantId_day_idx" ON "MerchantSlot"("merchantId", "day");

-- CreateIndex
CREATE INDEX "CallSession_callerId_startedAt_idx" ON "CallSession"("callerId", "startedAt");

-- CreateIndex
CREATE INDEX "CallSession_calleeId_startedAt_idx" ON "CallSession"("calleeId", "startedAt");

-- CreateIndex
CREATE INDEX "CallSession_tripId_idx" ON "CallSession"("tripId");

-- CreateIndex
CREATE INDEX "SOSEvent_status_createdAt_idx" ON "SOSEvent"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "LoyaltyTier_role_tier_key" ON "LoyaltyTier"("role", "tier");

-- AddForeignKey
ALTER TABLE "MerchantSlot" ADD CONSTRAINT "MerchantSlot_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
