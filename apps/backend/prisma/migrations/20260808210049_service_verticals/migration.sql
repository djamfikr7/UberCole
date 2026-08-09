-- CreateEnum
CREATE TYPE "SharedRideMode" AS ENUM ('COLLECTIF', 'INTERCITY', 'GATHERING');

-- CreateEnum
CREATE TYPE "ServiceProviderType" AS ENUM ('TOWING', 'ROADSIDE', 'GARAGE', 'MECHANIC');

-- AlterEnum
ALTER TYPE "DocumentType" ADD VALUE 'INTERCITY_PERMIT';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "VehicleType" ADD VALUE 'VAN';
ALTER TYPE "VehicleType" ADD VALUE 'MINIBUS';

-- CreateTable
CREATE TABLE "SharedRoute" (
    "id" TEXT NOT NULL,
    "mode" "SharedRideMode" NOT NULL,
    "originCityId" TEXT NOT NULL,
    "destinationCityId" TEXT NOT NULL,
    "lineId" TEXT,
    "name" TEXT NOT NULL,
    "permitDocUrl" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SharedRoute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SharedRouteStop" (
    "id" TEXT NOT NULL,
    "routeId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "address" TEXT NOT NULL,

    CONSTRAINT "SharedRouteStop_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RideTemplate" (
    "id" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "routeId" TEXT NOT NULL,
    "totalSeats" INTEGER NOT NULL,
    "pricePerSeat" DECIMAL(12,2) NOT NULL,
    "minSeatsToDepart" INTEGER NOT NULL DEFAULT 2,
    "frequency" TEXT NOT NULL,
    "daysOfWeek" INTEGER[],
    "departureTime" TEXT NOT NULL,
    "firstDepartureAt" TIMESTAMP(3),
    "validFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "validTo" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RideTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SharedRide" (
    "id" TEXT NOT NULL,
    "templateId" TEXT,
    "driverId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "routeId" TEXT NOT NULL,
    "mode" "SharedRideMode" NOT NULL DEFAULT 'INTERCITY',
    "departureAt" TIMESTAMP(3) NOT NULL,
    "arrivalAt" TIMESTAMP(3),
    "totalSeats" INTEGER NOT NULL,
    "bookedSeats" INTEGER NOT NULL DEFAULT 0,
    "pricePerSeat" DECIMAL(12,2) NOT NULL,
    "minSeatsToDepart" INTEGER NOT NULL DEFAULT 2,
    "thresholdMet" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'PUBLISHED',
    "cancellationReason" TEXT,
    "currentLat" DOUBLE PRECISION,
    "currentLng" DOUBLE PRECISION,
    "departedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SharedRide_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SharedRideStop" (
    "id" TEXT NOT NULL,
    "rideId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "address" TEXT NOT NULL,
    "arrivedAt" TIMESTAMP(3),

    CONSTRAINT "SharedRideStop_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeatBooking" (
    "id" TEXT NOT NULL,
    "rideId" TEXT NOT NULL,
    "riderId" TEXT NOT NULL,
    "seats" INTEGER NOT NULL DEFAULT 1,
    "amount" DECIMAL(12,2) NOT NULL,
    "paymentMethod" "PaymentMethod" NOT NULL DEFAULT 'CASH',
    "status" TEXT NOT NULL DEFAULT 'CONFIRMED',
    "cashCollectedByDriver" BOOLEAN NOT NULL DEFAULT false,
    "paymentId" TEXT,
    "pickupStopSeq" INTEGER,
    "dropoffStopSeq" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeatBooking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Delivery" (
    "id" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "courierId" TEXT,
    "serviceType" TEXT NOT NULL DEFAULT 'COURIER',
    "parcelWeightKg" DOUBLE PRECISION,
    "declaredValue" DECIMAL(12,2),
    "codAmount" DECIMAL(12,2),
    "pickupLat" DOUBLE PRECISION NOT NULL,
    "pickupLng" DOUBLE PRECISION NOT NULL,
    "pickupAddress" TEXT NOT NULL,
    "dropoffLat" DOUBLE PRECISION NOT NULL,
    "dropoffLng" DOUBLE PRECISION NOT NULL,
    "dropoffAddress" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'REQUESTED',
    "fare" DECIMAL(12,2) NOT NULL,
    "paymentMethod" "PaymentMethod" NOT NULL DEFAULT 'CASH',
    "codCollected" BOOLEAN NOT NULL DEFAULT false,
    "merchantOrderId" TEXT,
    "trackingToken" TEXT NOT NULL,
    "deliveredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Delivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServiceProvider" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "ServiceProviderType" NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "ratingAvg" DOUBLE PRECISION NOT NULL DEFAULT 5.0,
    "totalJobs" INTEGER NOT NULL DEFAULT 0,
    "currentLat" DOUBLE PRECISION,
    "currentLng" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ServiceProvider_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServicePricing" (
    "id" TEXT NOT NULL,
    "providerType" "ServiceProviderType" NOT NULL,
    "cityId" TEXT,
    "serviceCode" TEXT NOT NULL,
    "baseFee" DECIMAL(12,2) NOT NULL,
    "perKmFee" DECIMAL(12,2),
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ServicePricing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServiceJob" (
    "id" TEXT NOT NULL,
    "serviceCode" TEXT NOT NULL,
    "providerId" TEXT,
    "requesterId" TEXT NOT NULL,
    "locationLat" DOUBLE PRECISION NOT NULL,
    "locationLng" DOUBLE PRECISION NOT NULL,
    "locationAddress" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'REQUESTED',
    "fare" DECIMAL(12,2),
    "paymentMethod" "PaymentMethod" NOT NULL DEFAULT 'CASH',
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ServiceJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Merchant" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "cityId" TEXT,
    "commissionRate" DOUBLE PRECISION NOT NULL DEFAULT 0.15,
    "ratingAvg" DOUBLE PRECISION NOT NULL DEFAULT 5.0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Merchant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MerchantItem" (
    "id" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "price" DECIMAL(12,2) NOT NULL,
    "category" TEXT,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "MerchantItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MerchantOrder" (
    "id" TEXT NOT NULL,
    "merchantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "items" JSONB NOT NULL,
    "subtotal" DECIMAL(12,2) NOT NULL,
    "deliveryFee" DECIMAL(12,2) NOT NULL,
    "total" DECIMAL(12,2) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'CREATED',
    "deliveryId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MerchantOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FleetVehicle" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'AVAILABLE',
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "batteryLevel" INTEGER NOT NULL DEFAULT 100,
    "qrCode" TEXT NOT NULL,
    "cityId" TEXT,
    "parkingZoneId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FleetVehicle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FleetRide" (
    "id" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "minutes" INTEGER,
    "fare" DECIMAL(12,2),
    "paymentId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',

    CONSTRAINT "FleetRide_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ParkingZone" (
    "id" TEXT NOT NULL,
    "cityId" TEXT,
    "name" TEXT NOT NULL,
    "zoneGeo" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL DEFAULT 10,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ParkingZone_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SharedRoute_originCityId_destinationCityId_isActive_idx" ON "SharedRoute"("originCityId", "destinationCityId", "isActive");

-- CreateIndex
CREATE INDEX "SharedRouteStop_routeId_sequence_idx" ON "SharedRouteStop"("routeId", "sequence");

-- CreateIndex
CREATE INDEX "RideTemplate_routeId_status_idx" ON "RideTemplate"("routeId", "status");

-- CreateIndex
CREATE INDEX "SharedRide_routeId_departureAt_status_idx" ON "SharedRide"("routeId", "departureAt", "status");

-- CreateIndex
CREATE INDEX "SharedRide_driverId_status_idx" ON "SharedRide"("driverId", "status");

-- CreateIndex
CREATE INDEX "SharedRide_status_departureAt_idx" ON "SharedRide"("status", "departureAt");

-- CreateIndex
CREATE INDEX "SharedRideStop_rideId_sequence_idx" ON "SharedRideStop"("rideId", "sequence");

-- CreateIndex
CREATE INDEX "SeatBooking_rideId_status_idx" ON "SeatBooking"("rideId", "status");

-- CreateIndex
CREATE INDEX "SeatBooking_riderId_status_idx" ON "SeatBooking"("riderId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Delivery_trackingToken_key" ON "Delivery"("trackingToken");

-- CreateIndex
CREATE INDEX "Delivery_senderId_status_idx" ON "Delivery"("senderId", "status");

-- CreateIndex
CREATE INDEX "Delivery_courierId_status_idx" ON "Delivery"("courierId", "status");

-- CreateIndex
CREATE INDEX "Delivery_status_idx" ON "Delivery"("status");

-- CreateIndex
CREATE UNIQUE INDEX "ServiceProvider_userId_key" ON "ServiceProvider"("userId");

-- CreateIndex
CREATE INDEX "ServiceProvider_type_status_idx" ON "ServiceProvider"("type", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ServicePricing_providerType_cityId_serviceCode_key" ON "ServicePricing"("providerType", "cityId", "serviceCode");

-- CreateIndex
CREATE INDEX "ServiceJob_status_createdAt_idx" ON "ServiceJob"("status", "createdAt");

-- CreateIndex
CREATE INDEX "ServiceJob_providerId_status_idx" ON "ServiceJob"("providerId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Merchant_userId_key" ON "Merchant"("userId");

-- CreateIndex
CREATE INDEX "Merchant_status_cityId_idx" ON "Merchant"("status", "cityId");

-- CreateIndex
CREATE INDEX "MerchantItem_merchantId_isAvailable_idx" ON "MerchantItem"("merchantId", "isAvailable");

-- CreateIndex
CREATE INDEX "MerchantOrder_merchantId_status_idx" ON "MerchantOrder"("merchantId", "status");

-- CreateIndex
CREATE INDEX "MerchantOrder_userId_createdAt_idx" ON "MerchantOrder"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "FleetVehicle_qrCode_key" ON "FleetVehicle"("qrCode");

-- CreateIndex
CREATE INDEX "FleetVehicle_status_cityId_idx" ON "FleetVehicle"("status", "cityId");

-- CreateIndex
CREATE INDEX "FleetRide_userId_status_idx" ON "FleetRide"("userId", "status");

-- CreateIndex
CREATE INDEX "FleetRide_vehicleId_status_idx" ON "FleetRide"("vehicleId", "status");

-- AddForeignKey
ALTER TABLE "SharedRouteStop" ADD CONSTRAINT "SharedRouteStop_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "SharedRoute"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RideTemplate" ADD CONSTRAINT "RideTemplate_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "SharedRoute"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SharedRide" ADD CONSTRAINT "SharedRide_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "RideTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SharedRide" ADD CONSTRAINT "SharedRide_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "SharedRoute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SharedRideStop" ADD CONSTRAINT "SharedRideStop_rideId_fkey" FOREIGN KEY ("rideId") REFERENCES "SharedRide"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeatBooking" ADD CONSTRAINT "SeatBooking_rideId_fkey" FOREIGN KEY ("rideId") REFERENCES "SharedRide"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MerchantItem" ADD CONSTRAINT "MerchantItem_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MerchantOrder" ADD CONSTRAINT "MerchantOrder_merchantId_fkey" FOREIGN KEY ("merchantId") REFERENCES "Merchant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FleetRide" ADD CONSTRAINT "FleetRide_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "FleetVehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
