#!/usr/bin/env node

/**
 * Simplified Test Data Generator for InDrive02
 * Seeds the database with test users matching actual schema
 */

const { Pool } = require("pg");

const pool = new Pool({
  host: process.env.DB_HOST || "localhost",
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || "indrive",
  user: process.env.DB_USER || "postgres",
  password: process.env.DB_PASSWORD || "postgres",
});

const FIRST_NAMES = [
  "James",
  "John",
  "Mary",
  "Patricia",
  "Jennifer",
  "Michael",
  "Linda",
  "Elizabeth",
];
const LAST_NAMES = [
  "Smith",
  "Johnson",
  "Williams",
  "Brown",
  "Jones",
  "Garcia",
  "Miller",
  "Davis",
];

const VEHICLES = {
  ECONOMY: [
    { make: "Toyota", model: "Camry", year: 2019 },
    { make: "Honda", model: "Accord", year: 2020 },
  ],
  COMFORT: [
    { make: "BMW", model: "3 Series", year: 2020 },
    { make: "Mercedes", model: "C-Class", year: 2019 },
  ],
  PREMIUM: [
    { make: "Mercedes", model: "S-Class", year: 2021 },
    { make: "Tesla", model: "Model S", year: 2022 },
  ],
};

async function generateRiders(count) {
  console.log(`Generating ${count} riders...`);
  let success = 0;

  for (let i = 0; i < count; i++) {
    const first = FIRST_NAMES[i % FIRST_NAMES.length];
    const last = LAST_NAMES[i % LAST_NAMES.length];
    const phone = `+1555${String(1000000 + i).padStart(7, "0")}`;

    try {
      // Insert user
      const userRes = await pool.query(
        `INSERT INTO users (phone, email, role, status, first_name, last_name)
         VALUES ($1, $2, 'rider', 'active', $3, $4)
         ON CONFLICT (phone) DO UPDATE SET first_name = $3, last_name = $4 RETURNING id`,
        [
          phone,
          `${first.toLowerCase()}.${last.toLowerCase()}@test.com`,
          first,
          last,
        ],
      );

      const userId = userRes.rows[0].id;

      // Check if rider profile exists
      const exists = await pool.query(
        "SELECT 1 FROM rider_profiles WHERE user_id = $1",
        [userId],
      );
      if (exists.rows.length === 0) {
        await pool.query(
          "INSERT INTO rider_profiles (user_id, rating, total_rides) VALUES ($1, $2, $3)",
          [
            userId,
            (3.5 + Math.random() * 1.5).toFixed(1),
            Math.floor(Math.random() * 50),
          ],
        );
      }

      // Check if wallet exists
      const walletExists = await pool.query(
        "SELECT 1 FROM wallets WHERE user_id = $1 AND user_type = $2",
        [userId, "RIDER"],
      );
      if (walletExists.rows.length === 0) {
        await pool.query(
          "INSERT INTO wallets (user_id, user_type, balance, currency) VALUES ($1, $2, $3, $4)",
          [userId, "RIDER", (Math.random() * 100).toFixed(2), "USD"],
        );
      }

      success++;
    } catch (e) {
      console.error(`  Error: ${e.message}`);
    }
  }

  console.log(`✅ Created ${success} riders\n`);
  return success;
}

async function generateDrivers(count) {
  console.log(`Generating ${count} drivers...`);
  let success = 0;
  const types = Object.keys(VEHICLES);

  for (let i = 0; i < count; i++) {
    const first = FIRST_NAMES[(i + 4) % FIRST_NAMES.length];
    const last = LAST_NAMES[(i + 4) % LAST_NAMES.length];
    const phone = `+1666${String(1000000 + i).padStart(7, "0")}`;
    const vType = types[i % types.length];
    const vehicle = VEHICLES[vType][i % VEHICLES[vType].length];

    try {
      // Insert user
      const userRes = await pool.query(
        `INSERT INTO users (phone, email, role, status, first_name, last_name)
         VALUES ($1, $2, 'driver', 'active', $3, $4)
         ON CONFLICT (phone) DO UPDATE SET first_name = $3, last_name = $4 RETURNING id`,
        [
          phone,
          `${first.toLowerCase()}.${last.toLowerCase()}@test.com`,
          first,
          last,
        ],
      );

      const userId = userRes.rows[0].id;

      // Check if driver profile exists
      const exists = await pool.query(
        "SELECT 1 FROM driver_profiles WHERE user_id = $1",
        [userId],
      );
      if (exists.rows.length === 0) {
        await pool.query(
          `INSERT INTO driver_profiles (user_id, vehicle_type, vehicle_make, vehicle_model, vehicle_year, 
            vehicle_plate, rating, total_rides, is_approved) 
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true)`,
          [
            userId,
            vType,
            vehicle.make,
            vehicle.model,
            vehicle.year,
            `NY${Math.floor(Math.random() * 90000) + 10000}`,
            (4.0 + Math.random()).toFixed(1),
            Math.floor(Math.random() * 200),
          ],
        );
      }

      // Check if wallet exists
      const walletExists = await pool.query(
        "SELECT 1 FROM wallets WHERE user_id = $1 AND user_type = $2",
        [userId, "DRIVER"],
      );
      if (walletExists.rows.length === 0) {
        await pool.query(
          "INSERT INTO wallets (user_id, user_type, balance, currency) VALUES ($1, $2, $3, $4)",
          [userId, "DRIVER", (Math.random() * 300).toFixed(2), "USD"],
        );
      }

      success++;
    } catch (e) {
      console.error(`  Error: ${e.message}`);
    }
  }

  console.log(`✅ Created ${success} drivers\n`);
  return success;
}

async function main() {
  const args = process.argv.slice(2);
  const riderCount = parseInt(args[0]) || 20;
  const driverCount = parseInt(args[1]) || 10;

  console.log("╔════════════════════════════════════════╗");
  console.log("║   InDrive02 Data Generator            ║");
  console.log("╚════════════════════════════════════════╝\n");

  try {
    const riders = await generateRiders(riderCount);
    const drivers = await generateDrivers(driverCount);

    console.log("═══════════════════════════════════════");
    console.log("✅ Generation complete!");
    console.log(`   Riders:  ${riders}`);
    console.log(`   Drivers: ${drivers}`);
    console.log("═══════════════════════════════════════\n");
  } catch (error) {
    console.error("Error:", error);
  } finally {
    await pool.end();
  }
}

main();
