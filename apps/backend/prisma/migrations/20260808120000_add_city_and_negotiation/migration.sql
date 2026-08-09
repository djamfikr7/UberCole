-- 20260808120000_add_city_and_negotiation
-- ADR-0016 (First-Class City Model) + ADR-0017 (Negotiation tables).
-- STRICTLY ADDITIVE: creates new tables/columns/FKs only. Does NOT touch
-- tables/columns owned by other checkouts sharing this database.

-- CreateTable: City
CREATE TABLE "City" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "countryCode" TEXT NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "boundaryGeo" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "City_pkey" PRIMARY KEY ("id")
);

-- CreateTable: NegotiationOffer
CREATE TABLE "NegotiationOffer" (
    "id" TEXT NOT NULL,
    "riderId" TEXT NOT NULL,
    "pickupLat" DOUBLE PRECISION NOT NULL,
    "pickupLng" DOUBLE PRECISION NOT NULL,
    "pickupAddress" TEXT NOT NULL,
    "destinationLat" DOUBLE PRECISION NOT NULL,
    "destinationLng" DOUBLE PRECISION NOT NULL,
    "destinationAddress" TEXT NOT NULL,
    "vehicleType" "VehicleType" NOT NULL DEFAULT 'ECONOMY',
    "paymentMethod" "PaymentMethod" NOT NULL DEFAULT 'CASH',
    "offeredAmount" DECIMAL(12,2) NOT NULL,
    "floorAmount" DECIMAL(12,2) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedResponseId" TEXT,
    "tripId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NegotiationOffer_pkey" PRIMARY KEY ("id")
);

-- CreateTable: NegotiationResponse
CREATE TABLE "NegotiationResponse" (
    "id" TEXT NOT NULL,
    "offerId" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "respondedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NegotiationResponse_pkey" PRIMARY KEY ("id")
);

-- AlterTable: Trip (nullable, additive)
ALTER TABLE "Trip" ADD COLUMN "negotiationOfferId" TEXT;

-- AlterTable: SurgeZone (nullable, additive)
ALTER TABLE "SurgeZone" ADD COLUMN "cityId" TEXT;

-- Foreign keys to City (columns already exist; additive constraints)
ALTER TABLE "PricingRule" ADD CONSTRAINT "PricingRule_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Promotion" ADD CONSTRAINT "Promotion_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SurgeZone" ADD CONSTRAINT "SurgeZone_cityId_fkey" FOREIGN KEY ("cityId") REFERENCES "City"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "NegotiationResponse" ADD CONSTRAINT "NegotiationResponse_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "NegotiationOffer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Indexes
CREATE INDEX "NegotiationOffer_status_expiresAt_idx" ON "NegotiationOffer"("status", "expiresAt");
CREATE INDEX "NegotiationOffer_riderId_status_idx" ON "NegotiationOffer"("riderId", "status");
CREATE INDEX "NegotiationResponse_offerId_status_idx" ON "NegotiationResponse"("offerId", "status");
CREATE INDEX "SurgeZone_cityId_isActive_idx" ON "SurgeZone"("cityId", "isActive");
