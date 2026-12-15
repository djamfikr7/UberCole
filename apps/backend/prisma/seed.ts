/**
 * UberCole Database Seed Script
 * Seeds: admin user, pricing rules for all vehicle types, sample surge zone
 */

import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';
import { postLedgerTx } from '../src/services/ledger.service.js';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // ─── Admin User ───
  const adminPassword = await argon2.hash('admin12345', { type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 4 });
  const admin = await prisma.user.upsert({
    where: { email: 'admin@ubercole.test' },
    update: {},
    create: {
      email: 'admin@ubercole.test',
      passwordHash: adminPassword,
      fullName: 'Admin User',
      role: 'ADMIN',
      isVerified: true,
      emailVerified: true,
      // NOTE: no adminProfile — dropped by migration 20260811141500 (G8).
    },
  });
  console.log('  ✓ Admin user:', admin.email);

  // ─── Dispatcher User ───
  const dispatcherPassword = await argon2.hash('dispatcher12345', { type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 4 });
  const dispatcher = await prisma.user.upsert({
    where: { email: 'dispatcher@ubercole.test' },
    update: {},
    create: {
      email: 'dispatcher@ubercole.test',
      passwordHash: dispatcherPassword,
      fullName: 'Dispatcher User',
      role: 'DISPATCHER',
      isVerified: true,
      emailVerified: true,
    },
  });
  console.log('  ✓ Dispatcher user:', dispatcher.email);

  // ─── Default City (ADR-0016) ───
  // Anchor city for pricing rules, promotions and surge zones. Existing
  // rows are backfilled to this city so cityId FKs stay consistent.
  let city = await prisma.city.findFirst({ where: { name: 'Algiers' } });
  if (!city) {
    city = await prisma.city.create({
      data: {
        name: 'Algiers',
        countryCode: 'DZ',
        timezone: 'Africa/Algiers',
        currency: 'DZD', // Algeria market (ADR-0019)
        isActive: true,
      },
    });
    console.log('  ✓ Default city: Algiers');
  } else {
    console.log('  ✓ Default city already exists: Algiers');
  }

  // ─── Rider User ───
  const riderPassword = await argon2.hash('rider12345', { type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 4 });
  const rider = await prisma.user.upsert({
    where: { email: 'rider@ubercole.test' },
    update: {},
    create: {
      email: 'rider@ubercole.test',
      passwordHash: riderPassword,
      fullName: 'Test Rider',
      role: 'RIDER',
      isVerified: true,
      emailVerified: true,
      riderProfile: { create: {} },
    },
  });
  console.log('  ✓ Rider user:', rider.email);

  // ─── Driver User ───
  const driverPassword = await argon2.hash('driver12345', { type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 4 });
  const driver = await prisma.user.upsert({
    where: { email: 'driver@ubercole.test' },
    update: {},
    create: {
      email: 'driver@ubercole.test',
      passwordHash: driverPassword,
      fullName: 'Test Driver',
      role: 'DRIVER',
      isVerified: true,
      emailVerified: true,
      driverProfile: { create: { status: 'OFFLINE', ratingAvg: 4.8, totalTrips: 0 } },
    },
  });
  console.log('  ✓ Driver user:', driver.email);

  // ─── Pricing Rules ───
  const vehicleTypes = [
    { type: 'ECONOMY', base: 1.5, perKm: 0.85, perMin: 0.18, min: 3.0, booking: 1.0, cancel: 2.0 },
    { type: 'COMFORT', base: 2.0, perKm: 1.10, perMin: 0.25, min: 4.0, booking: 1.0, cancel: 3.0 },
    { type: 'PREMIUM', base: 3.0, perKm: 1.75, perMin: 0.45, min: 6.0, booking: 1.5, cancel: 5.0 },
    { type: 'XL', base: 2.5, perKm: 1.45, perMin: 0.30, min: 5.0, booking: 1.5, cancel: 4.0 },
    { type: 'LUX', base: 5.0, perKm: 2.50, perMin: 0.75, min: 10.0, booking: 2.0, cancel: 8.0 },
    { type: 'BIKE', base: 1.0, perKm: 0.40, perMin: 0.10, min: 2.0, booking: 0.5, cancel: 1.0 },
  ];

  for (const v of vehicleTypes) {
    const existing = await prisma.pricingRule.findFirst({ where: { vehicleType: v.type as any, isActive: true } });
    if (!existing) {
      await prisma.pricingRule.create({
        data: {
          vehicleType: v.type as any,
          baseFare: v.base,
          perKmRate: v.perKm,
          perMinRate: v.perMin,
          minFare: v.min,
          bookingFee: v.booking,
          cancellationFee: v.cancel,
          surgeEnabled: true,
          maxSurgeMultiplier: 3.0,
          cityId: city.id,
          effectiveFrom: new Date(),
        },
      });
      console.log(`  ✓ Pricing rule: ${v.type}`);
    } else if (existing.cityId === null && city) {
      // Backfill cityId on pre-existing rules (rows created before ADR-0016)
      await prisma.pricingRule.update({ where: { id: existing.id }, data: { cityId: city.id } });
    }
  }

  // ─── Sample Surge Zone ───
  const surgeZone = await prisma.surgeZone.findFirst({ where: { name: 'Downtown Peak' } });
  if (!surgeZone) {
    await prisma.surgeZone.create({
      data: {
        name: 'Downtown Peak',
        zoneGeo: '{"type":"Polygon","coordinates":[[[-73.99,40.75],[-73.97,40.75],[-73.97,40.77],[-73.99,40.77],[-73.99,40.75]]]}',
        multiplier: 1.5,
        isActive: true,
        cityId: city.id,
      },
    });
    console.log('  ✓ Surge zone: Downtown Peak');
  } else if (surgeZone.cityId === null && city) {
    await prisma.surgeZone.update({ where: { id: surgeZone.id }, data: { cityId: city.id } });
  }

  // ─── Wallets for test users ───
  // Funded through the double-entry ledger as well, so the Wallet cache and the
  // books agree from the first run (idempotent: one opening txn per wallet).
  const riderWallet = await prisma.wallet.findUnique({ where: { userId: rider.id } });
  if (!riderWallet) {
    const wallet = await prisma.wallet.create({ data: { userId: rider.id, balance: 50.0 } });
    await prisma.$transaction(async (tx) => {
      await postLedgerTx(tx, {
        type: 'OPENING_BALANCE',
        idempotencyKey: `seed:opening:wallet:${wallet.id}`,
        refType: 'Wallet',
        refId: wallet.id,
        postings: [
          { ownerType: 'PLATFORM', ownerId: 'platform', kind: 'PLATFORM_FLOAT', direction: 'DEBIT', amount: 50 },
          { ownerType: 'USER', ownerId: rider.id, kind: 'USER_WALLET', direction: 'CREDIT', amount: 50 },
        ],
      });
    });
    console.log('  ✓ Rider wallet: 50 DA (ledger-backed)');
  }

  const driverWallet = await prisma.wallet.findUnique({ where: { userId: driver.id } });
  if (!driverWallet) {
    await prisma.wallet.create({ data: { userId: driver.id, balance: 0.0 } });
    console.log('  ✓ Driver wallet: 0 DA');
  }

  // ─── Vehicle for test driver (required for matching eligibility) ───
  // The matching worker filters candidates by activeVehicle { type, status: 'ACTIVE' },
  // so the seeded driver needs an active vehicle to receive trip offers.
  const driverProfile = await prisma.driverProfile.findUnique({ where: { userId: driver.id } });
  if (driverProfile) {
    const plateNumber = 'TEST-DRIVER-001';
    let vehicle = await prisma.vehicle.findUnique({ where: { plateNumber } });
    if (!vehicle) {
      vehicle = await prisma.vehicle.create({
        data: {
          driverId: driverProfile.id,
          make: 'Toyota',
          model: 'Corolla',
          year: 2022,
          color: 'White',
          plateNumber,
          type: 'ECONOMY',
          status: 'ACTIVE',
          seats: 4,
          hasAC: true,
        },
      });
      console.log('  ✓ Driver vehicle: Toyota Corolla (ECONOMY, ACTIVE)');
    }
    if (driverProfile.activeVehicleId !== vehicle.id) {
      await prisma.driverProfile.update({
        where: { id: driverProfile.id },
        data: { activeVehicleId: vehicle.id },
      });
      console.log('  ✓ Vehicle linked as driver active vehicle');
    }
  }

  // ─── Merchant User (merchant app + settlement E2E) ───
  const merchantPassword = await argon2.hash('merchant12345', { type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 4 });
  const merchantUser = await prisma.user.upsert({
    where: { email: 'merchant@ubercole.test' },
    // Keep the demo credentials authoritative on re-seeds.
    update: { passwordHash: merchantPassword },
    create: {
      email: 'merchant@ubercole.test',
      passwordHash: merchantPassword,
      fullName: 'Test Merchant',
      role: 'MERCHANT',
      isVerified: true,
      emailVerified: true,
    },
  });
  let merchant = await prisma.merchant.findUnique({ where: { userId: merchantUser.id } });
  if (!merchant) {
    merchant = await prisma.merchant.create({
      data: {
        userId: merchantUser.id,
        name: 'Test Merchant Kitchen',
        kind: 'RESTAURANT',
        status: 'ACTIVE',
        cityId: city.id,
        items: { create: [{ name: 'Couscous', price: 350 }] },
      },
    });
    console.log('  ✓ Merchant user + kitchen');
  }
  const merchantWallet = await prisma.wallet.findUnique({ where: { userId: merchantUser.id } });
  if (!merchantWallet) {
    await prisma.wallet.create({ data: { userId: merchantUser.id, balance: 0 } });
    console.log('  ✓ Merchant wallet: 0 DA');
  }

  // ─── Promotion Code ───
  const promo = await prisma.promotion.findUnique({ where: { code: 'WELCOME10' } });
  if (!promo) {
    await prisma.promotion.create({
      data: {
        code: 'WELCOME10',
        type: 'PERCENTAGE',
        value: 10,
        maxDiscount: 5.0,
        maxUses: 1000,
        usesCount: 0,
        perUserLimit: 1,
        validFrom: new Date(),
        validTo: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000), // 90 days from now
        isActive: true,
        cityId: city.id,
      },
    });
    console.log('  ✓ Promo: WELCOME10 (10% off, max $5)');
  }

  console.log('\n✅ Seed complete!');
  console.log('   Admin:   admin@ubercole.test / admin12345');
  console.log('   Rider:   rider@ubercole.test / rider12345');
  console.log('   Driver:  driver@ubercole.test / driver12345');
  console.log('   Dispatch: dispatcher@ubercole.test / dispatcher12345');
  console.log('   Promo:   WELCOME10');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
