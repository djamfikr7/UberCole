/**
 * Driver Full Shift Cycle - Integration Test
 *
 * Simulates a REAL DRIVER's complete journey through the RideX platform:
 * Registration → KYC → Approval → Online → Location → Ride → Trip → Payout
 *
 * Usage:
 *   npx tsx test/journeys/driver-journey-1-shift.ts
 *
 * Environment:
 *   BASE_URL        - API Gateway URL (default: http://localhost:9000)
 *   OTP_CODE        - OTP code for verification (default: 123456)
 *   ADMIN_USER_ID   - Admin user ID for KYC approval (default: admin-uuid-0000-0000-000000000001)
 */

// ─── Configuration ───────────────────────────────────────────────────────────

const BASE_URL = process.env.BASE_URL || "http://localhost:9000";
const OTP_CODE = process.env.OTP_CODE || "123456";
const ADMIN_USER_ID =
  process.env.ADMIN_USER_ID || "admin-uuid-0000-0000-000000000001";

// Test driver data
const DRIVER_PHONE = `+1555${String(Math.floor(Math.random() * 10000000)).padStart(7, "0")}`;
const DRIVER_FIRST = "Marcus";
const DRIVER_LAST = "Driver";
const DRIVER_EMAIL = `marcus.driver.${Date.now()}@test.com`;
const DRIVER_CITY = "San Francisco";

// Coordinates for the journey
const DRIVER_START = { lat: 37.7749, lng: -122.4194 }; // Downtown SF
const PICKUP_LOC = { lat: 37.7849, lng: -122.4094 }; // Slightly north
const DROPOFF_LOC = { lat: 37.7949, lng: -122.3994 }; // Further north

// ─── Types ───────────────────────────────────────────────────────────────────

interface TestResult {
  step: number;
  name: string;
  pass: boolean;
  duration: number;
  detail?: string;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const results: TestResult[] = [];
let driverUserId = "";
let accessToken = "";
let rideId = "";

async function req(
  method: string,
  url: string,
  body?: unknown,
  headers?: Record<string, string>,
) {
  const opts: RequestInit = {
    method,
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
  };
  if (body && method !== "GET") {
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(url, opts);
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function step(
  num: number,
  name: string,
  fn: () => Promise<{ pass: boolean; detail?: string }>,
) {
  const t0 = Date.now();
  try {
    const { pass, detail } = await fn();
    const dur = Date.now() - t0;
    results.push({ step: num, name, pass, duration: dur, detail });
    const icon = pass ? "✅" : "❌";
    console.log(
      `  ${icon} Step ${num}: ${name} (${dur}ms)${detail ? ` — ${detail}` : ""}`,
    );
  } catch (err: any) {
    const dur = Date.now() - t0;
    results.push({
      step: num,
      name,
      pass: false,
      duration: dur,
      detail: err.message,
    });
    console.log(`  ❌ Step ${num}: ${name} (${dur}ms) — ERROR: ${err.message}`);
  }
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function authHeaders() {
  return { Authorization: `Bearer ${accessToken}` };
}

// ─── Main Test ───────────────────────────────────────────────────────────────

async function main() {
  console.log("╔══════════════════════════════════════════════════════════╗");
  console.log("║        RideX — Driver Full Shift Cycle Test             ║");
  console.log("╚══════════════════════════════════════════════════════════╝");
  console.log(`  Base URL: ${BASE_URL}`);
  console.log(`  Driver Phone: ${DRIVER_PHONE}`);
  console.log(`  Started: ${new Date().toISOString()}\n`);

  // ── Step 1: Driver Registration ──────────────────────────────────────────
  await step(1, "Driver Registration", async () => {
    const { status, data } = await req(
      "POST",
      `${BASE_URL}/api/v1/auth/register/driver`,
      {
        phone: DRIVER_PHONE,
        firstName: DRIVER_FIRST,
        lastName: DRIVER_LAST,
        email: DRIVER_EMAIL,
        city: DRIVER_CITY,
      },
    );
    if (status === 201 && data.success && data.data?.userId) {
      driverUserId = data.data.userId;
      return { pass: true, detail: `userId=${driverUserId}` };
    }
    return {
      pass: false,
      detail: `status=${status} body=${JSON.stringify(data)}`,
    };
  });

  await sleep(1000);

  // ── Step 2: Send & Verify OTP ────────────────────────────────────────────
  await step(2, "Send OTP", async () => {
    const { status, data } = await req(
      "POST",
      `${BASE_URL}/api/v1/auth/otp/send`,
      { phone: DRIVER_PHONE, purpose: "LOGIN" },
    );
    if (status === 200 && data.success) {
      return { pass: true, detail: "OTP sent" };
    }
    return {
      pass: false,
      detail: `status=${status} body=${JSON.stringify(data)}`,
    };
  });

  await step(3, "Verify OTP → Get Access Token", async () => {
    const { status, data } = await req(
      "POST",
      `${BASE_URL}/api/v1/auth/otp/verify`,
      { phone: DRIVER_PHONE, code: OTP_CODE },
    );
    if (status === 200 && data.success && data.data?.accessToken) {
      accessToken = data.data.accessToken;
      return { pass: true, detail: `token=${accessToken.slice(0, 20)}...` };
    }
    return {
      pass: false,
      detail: `status=${status} body=${JSON.stringify(data)}`,
    };
  });

  await sleep(1000);

  // ── Step 4: Upload KYC Documents ─────────────────────────────────────────
  await step(
    4,
    "Upload KYC Documents (LICENCE, REGISTRATION, INSURANCE)",
    async () => {
      const docs = [
        { type: "LICENCE", fileKey: `docs/${driverUserId}/licence.pdf` },
        {
          type: "REGISTRATION",
          fileKey: `docs/${driverUserId}/registration.pdf`,
        },
        { type: "INSURANCE", fileKey: `docs/${driverUserId}/insurance.pdf` },
      ];
      const uploaded: string[] = [];
      for (const doc of docs) {
        const { status, data } = await req(
          "POST",
          `${BASE_URL}/api/v1/drivers/me/kyc/documents`,
          doc,
          authHeaders(),
        );
        if (status === 201 && data.success) {
          uploaded.push(doc.type);
        } else {
          return {
            pass: false,
            detail: `Failed ${doc.type}: status=${status} ${JSON.stringify(data)}`,
          };
        }
      }
      return { pass: true, detail: `Uploaded: ${uploaded.join(", ")}` };
    },
  );

  await step(5, "Verify Documents = PENDING", async () => {
    const { status, data } = await req(
      "GET",
      `${BASE_URL}/api/v1/drivers/me/kyc/documents`,
      undefined,
      authHeaders(),
    );
    if (status === 200 && data.success && Array.isArray(data.data)) {
      const allPending = data.data.every((d: any) => d.status === "PENDING");
      if (allPending && data.data.length >= 3) {
        return { pass: true, detail: `${data.data.length} documents PENDING` };
      }
      return {
        pass: false,
        detail: `Not all PENDING: ${JSON.stringify(data.data.map((d: any) => d.status))}`,
      };
    }
    return {
      pass: false,
      detail: `status=${status} body=${JSON.stringify(data)}`,
    };
  });

  await sleep(1000);

  // ── Step 6: Vehicle Registration ─────────────────────────────────────────
  await step(6, "Register Vehicle", async () => {
    const { status, data } = await req(
      "PUT",
      `${BASE_URL}/api/v1/drivers/${driverUserId}/vehicle`,
      {
        vehicleType: "STANDARD",
        vehicleMake: "Toyota",
        vehicleModel: "Camry",
        vehicleYear: 2022,
        vehicleColor: "Silver",
        vehiclePlate: "ABC-1234",
        licenceNumber: "DL-9876543",
        licenceExpiry: "2028-12-31T00:00:00Z",
      },
      authHeaders(),
    );
    if (status === 200 && data.success) {
      return { pass: true, detail: "Vehicle registered" };
    }
    return {
      pass: false,
      detail: `status=${status} body=${JSON.stringify(data)}`,
    };
  });

  await sleep(500);

  // ── Step 7: Admin Approval (simulated via driver-service KYC approve) ────
  await step(7, "Admin Approve KYC", async () => {
    const { status, data } = await req(
      "PUT",
      `${BASE_URL}/api/v1/drivers/${driverUserId}/kyc/approve`,
      { adminId: ADMIN_USER_ID, notes: "Integration test approval" },
      authHeaders(),
    );
    if (status === 200 && data.success) {
      return { pass: true, detail: "KYC approved" };
    }
    return {
      pass: false,
      detail: `status=${status} body=${JSON.stringify(data)}`,
    };
  });

  await step(8, "Verify Driver Status = APPROVED", async () => {
    const { status, data } = await req(
      "GET",
      `${BASE_URL}/api/v1/drivers/me/kyc/status`,
      undefined,
      authHeaders(),
    );
    if (status === 200 && data.success) {
      const kycStatus = data.data?.kycStatus || data.data?.status;
      if (kycStatus === "APPROVED") {
        return { pass: true, detail: `KYC status: ${kycStatus}` };
      }
      return { pass: false, detail: `KYC status: ${kycStatus}` };
    }
    return {
      pass: false,
      detail: `status=${status} body=${JSON.stringify(data)}`,
    };
  });

  await sleep(1000);

  // ── Step 9: Go Online ────────────────────────────────────────────────────
  await step(9, "Go Online", async () => {
    const { status, data } = await req(
      "PUT",
      `${BASE_URL}/api/v1/drivers/${driverUserId}/status`,
      { isOnline: true },
      authHeaders(),
    );
    if (status === 200 && data.success) {
      return { pass: true, detail: "Driver online" };
    }
    return {
      pass: false,
      detail: `status=${status} body=${JSON.stringify(data)}`,
    };
  });

  await step(10, "Verify isOnline = true", async () => {
    const { status, data } = await req(
      "GET",
      `${BASE_URL}/api/v1/drivers/${driverUserId}`,
      undefined,
      authHeaders(),
    );
    if (status === 200 && data.success) {
      const isOnline = data.data?.isOnline;
      if (isOnline === true) {
        return { pass: true, detail: "isOnline = true" };
      }
      return { pass: false, detail: `isOnline = ${isOnline}` };
    }
    return {
      pass: false,
      detail: `status=${status} body=${JSON.stringify(data)}`,
    };
  });

  await sleep(500);

  // ── Step 11: Broadcast Location (5 pings over 10s) ───────────────────────
  await step(11, "Broadcast Location (5 pings)", async () => {
    const pings: { lat: number; lng: number; heading: number }[] = [];
    for (let i = 0; i < 5; i++) {
      const lat = DRIVER_START.lat + i * 0.001;
      const lng = DRIVER_START.lng + i * 0.001;
      const heading = (i * 45) % 360;
      const { status, data } = await req(
        "POST",
        `${BASE_URL}/api/v1/location/driver/update`,
        { lat, lng, heading, speed: 30, accuracy: 10 },
        authHeaders(),
      );
      if (status === 200 && data.success) {
        pings.push({ lat, lng, heading });
      } else {
        return {
          pass: false,
          detail: `Ping ${i + 1} failed: status=${status} ${JSON.stringify(data)}`,
        };
      }
      if (i < 4) await sleep(2000);
    }
    return { pass: true, detail: `5/5 location pings accepted` };
  });

  await sleep(500);

  // ── Step 12: Simulate Receiving a Ride Request ───────────────────────────
  // The driver doesn't create rides — a rider does. We simulate by:
  // 1. Creating a ride via ride-service directly (as if a rider created it)
  // 2. Triggering matching to find our driver
  // 3. Accepting the ride on behalf of the driver

  await step(
    12,
    "Simulate Ride Request (create ride + trigger matching)",
    async () => {
      // Create a ride directly via ride-service (simulating a rider request)
      const riderId = "rider-integration-test-0000-000000000001";
      const vehicleTypeId = "550e8400-e29b-41d4-a716-446655440001"; // standard

      const { status, data } = await req(
        "POST",
        `${BASE_URL}/api/v1/rides`,
        {
          pickupAddress: "Market St, San Francisco",
          pickupCoords: PICKUP_LOC,
          dropoffAddress: "Mission St, San Francisco",
          dropoffCoords: DROPOFF_LOC,
          vehicleTypeId,
        },
        { Authorization: `Bearer ${accessToken}`, "x-user-id": riderId },
      );

      if (status === 201 && data.success && data.data?.id) {
        rideId = data.data.id;
        const fare = data.data.fareEstimate || "N/A";
        const distance = data.data.distanceKm || "N/A";

        // Trigger matching to find our driver
        await req(
          "POST",
          `${BASE_URL}/api/matching/debug/trigger`,
          {
            rideId,
            riderId,
            pickupCoords: PICKUP_LOC,
            vehicleType: "standard",
            fareEstimate: typeof fare === "number" ? fare : 15.0,
          },
          authHeaders(),
        );

        return {
          pass: true,
          detail: `rideId=${rideId}, fare=$${fare}, distance=${distance}km`,
        };
      }
      return {
        pass: false,
        detail: `status=${status} body=${JSON.stringify(data)}`,
      };
    },
  );

  await sleep(2000); // "thinking time"

  // ── Step 13: Accept Ride ─────────────────────────────────────────────────
  await step(13, "Accept Ride", async () => {
    if (!rideId) return { pass: false, detail: "No rideId available" };

    const { status, data } = await req(
      "POST",
      `${BASE_URL}/api/v1/rides/${rideId}/accept`,
      { driverId: driverUserId },
    );

    if (status === 200 && data.success) {
      const rideStatus = data.data?.status;
      if (rideStatus === "ACCEPTED") {
        return { pass: true, detail: `Ride accepted, status=${rideStatus}` };
      }
      return { pass: false, detail: `Unexpected status: ${rideStatus}` };
    }
    return {
      pass: false,
      detail: `status=${status} body=${JSON.stringify(data)}`,
    };
  });

  await sleep(500);

  // ── Step 14: Navigate to Pickup (get route + 3 location updates) ─────────
  await step(
    14,
    "Navigate to Pickup (route + 3 location updates)",
    async () => {
      // Get route from current position to pickup
      const { status: routeStatus, data: routeData } = await req(
        "GET",
        `${BASE_URL}/api/v1/location/route?originLat=${DRIVER_START.lat + 0.004}&originLng=${DRIVER_START.lng + 0.004}&destLat=${PICKUP_LOC.lat}&destLng=${PICKUP_LOC.lng}`,
        undefined,
        authHeaders(),
      );

      if (routeStatus !== 200 || !routeData.success) {
        return {
          pass: false,
          detail: `Route fetch failed: status=${routeStatus}`,
        };
      }

      // Simulate 3 location updates approaching pickup
      for (let i = 0; i < 3; i++) {
        const progress = (i + 1) / 3;
        const lat =
          DRIVER_START.lat +
          0.004 +
          (PICKUP_LOC.lat - (DRIVER_START.lat + 0.004)) * progress;
        const lng =
          DRIVER_START.lng +
          0.004 +
          (PICKUP_LOC.lng - (DRIVER_START.lng + 0.004)) * progress;

        const { status, data } = await req(
          "POST",
          `${BASE_URL}/api/v1/location/driver/update`,
          { lat, lng, heading: 45, speed: 25, accuracy: 8 },
          authHeaders(),
        );

        if (status !== 200 || !data.success) {
          return { pass: false, detail: `Location update ${i + 1} failed` };
        }
        await sleep(1000);
      }

      return {
        pass: true,
        detail: "Route fetched + 3/3 location updates sent",
      };
    },
  );

  await sleep(1000);

  // ── Step 15: Arrive at Pickup ────────────────────────────────────────────
  await step(15, "Arrive at Pickup", async () => {
    if (!rideId) return { pass: false, detail: "No rideId available" };

    const { status, data } = await req(
      "PUT",
      `${BASE_URL}/api/v1/rides/${rideId}/arrived`,
      undefined,
      authHeaders(),
    );

    if (status === 200 && data.success) {
      const rideStatus = data.data?.status;
      if (rideStatus === "DRIVER_ARRIVED") {
        return { pass: true, detail: `Status: ${rideStatus}` };
      }
      return { pass: false, detail: `Unexpected status: ${rideStatus}` };
    }
    return {
      pass: false,
      detail: `status=${status} body=${JSON.stringify(data)}`,
    };
  });

  await sleep(1000); // waiting for rider

  // ── Step 16: Start Trip ──────────────────────────────────────────────────
  await step(16, "Start Trip", async () => {
    if (!rideId) return { pass: false, detail: "No rideId available" };

    const { status, data } = await req(
      "PUT",
      `${BASE_URL}/api/v1/rides/${rideId}/start`,
      undefined,
      authHeaders(),
    );

    if (status === 200 && data.success) {
      const rideStatus = data.data?.status;
      if (rideStatus === "STARTED") {
        return { pass: true, detail: `Status: ${rideStatus}` };
      }
      return { pass: false, detail: `Unexpected status: ${rideStatus}` };
    }
    return {
      pass: false,
      detail: `status=${status} body=${JSON.stringify(data)}`,
    };
  });

  await sleep(3000); // simulating trip

  // ── Step 17: Complete Trip ───────────────────────────────────────────────
  await step(17, "Complete Trip", async () => {
    if (!rideId) return { pass: false, detail: "No rideId available" };

    const { status, data } = await req(
      "PUT",
      `${BASE_URL}/api/v1/rides/${rideId}/complete`,
      { completedAt: new Date().toISOString() },
      authHeaders(),
    );

    if (status === 200 && data.success) {
      const rideStatus = data.data?.status;
      const finalFare =
        data.data?.finalFare ?? data.data?.fareEstimate ?? "N/A";
      if (rideStatus === "COMPLETED") {
        return {
          pass: true,
          detail: `Status: ${rideStatus}, Final Fare: $${finalFare}`,
        };
      }
      return { pass: false, detail: `Unexpected status: ${rideStatus}` };
    }
    return {
      pass: false,
      detail: `status=${status} body=${JSON.stringify(data)}`,
    };
  });

  await sleep(1000);

  // ── Step 18: Rate Rider ──────────────────────────────────────────────────
  await step(18, "Rate Rider", async () => {
    if (!rideId) return { pass: false, detail: "No rideId available" };

    const { status, data } = await req(
      "POST",
      `${BASE_URL}/api/v1/rides/${rideId}/rate`,
      {
        rating: 5,
        tags: ["friendly", "on-time"],
        comment: "Great rider!",
      },
      authHeaders(),
    );

    if (status === 200 && data.success) {
      return { pass: true, detail: "Rating saved (5 stars)" };
    }
    return {
      pass: false,
      detail: `status=${status} body=${JSON.stringify(data)}`,
    };
  });

  await sleep(500);

  // ── Step 19: Check Earnings ──────────────────────────────────────────────
  await step(19, "Check Today's Earnings", async () => {
    const { status, data } = await req(
      "GET",
      `${BASE_URL}/api/v1/earnings?period=day`,
      undefined,
      authHeaders(),
    );

    if (status === 200 && data.success) {
      const earnings = data.data;
      const total = earnings?.total ?? earnings?.amount ?? "N/A";
      const trips = earnings?.trips ?? earnings?.tripCount ?? "N/A";
      return { pass: true, detail: `Total: $${total}, Trips: ${trips}` };
    }
    return {
      pass: false,
      detail: `status=${status} body=${JSON.stringify(data)}`,
    };
  });

  await sleep(500);

  // ── Step 20: Go Offline ──────────────────────────────────────────────────
  await step(20, "Go Offline", async () => {
    const { status, data } = await req(
      "PUT",
      `${BASE_URL}/api/v1/drivers/${driverUserId}/status`,
      { isOnline: false },
      authHeaders(),
    );

    if (status === 200 && data.success) {
      return { pass: true, detail: "Driver offline" };
    }
    return {
      pass: false,
      detail: `status=${status} body=${JSON.stringify(data)}`,
    };
  });

  await step(21, "Verify isOnline = false", async () => {
    const { status, data } = await req(
      "GET",
      `${BASE_URL}/api/v1/drivers/${driverUserId}`,
      undefined,
      authHeaders(),
    );

    if (status === 200 && data.success) {
      const isOnline = data.data?.isOnline;
      if (isOnline === false) {
        return { pass: true, detail: "isOnline = false" };
      }
      return { pass: false, detail: `isOnline = ${isOnline}` };
    }
    return {
      pass: false,
      detail: `status=${status} body=${JSON.stringify(data)}`,
    };
  });

  await sleep(500);

  // ── Step 22: Request Payout ──────────────────────────────────────────────
  await step(22, "Request Payout", async () => {
    const { status, data } = await req(
      "POST",
      `${BASE_URL}/api/v1/payouts`,
      {
        userId: driverUserId,
        amount: 25.0,
        instant: false,
      },
      authHeaders(),
    );

    if (status === 201 && data.success) {
      const payoutStatus = data.data?.status;
      const payoutId = data.data?.id;
      if (payoutStatus === "PENDING") {
        return {
          pass: true,
          detail: `Payout ${payoutId} status: ${payoutStatus}`,
        };
      }
      return {
        pass: true,
        detail: `Payout ${payoutId} status: ${payoutStatus}`,
      };
    }
    return {
      pass: false,
      detail: `status=${status} body=${JSON.stringify(data)}`,
    };
  });

  await sleep(1000);

  // ─── Summary ──────────────────────────────────────────────────────────────
  console.log("\n╔══════════════════════════════════════════════════════════╗");
  console.log("║                    TEST SUMMARY                          ║");
  console.log("╚══════════════════════════════════════════════════════════╝\n");

  const passed = results.filter((r) => r.pass).length;
  const failed = results.filter((r) => !r.pass).length;
  const total = results.length;
  const totalTime = results.reduce((sum, r) => sum + r.duration, 0);

  console.log(`  Total Steps: ${total}`);
  console.log(`  ✅ Passed:   ${passed}`);
  console.log(`  ❌ Failed:   ${failed}`);
  console.log(`  ⏱  Total Time: ${(totalTime / 1000).toFixed(1)}s\n`);

  if (failed > 0) {
    console.log("  Failed Steps:");
    results
      .filter((r) => !r.pass)
      .forEach((r) => {
        console.log(
          `    Step ${r.step}: ${r.name} — ${r.detail || "No detail"}`,
        );
      });
    console.log("");
  }

  // Step detail table
  console.log("  Step Details:");
  console.log("  ─────────────────────────────────────────────────────────");
  results.forEach((r) => {
    const icon = r.pass ? "✅" : "❌";
    console.log(
      `  ${icon} Step ${String(r.step).padStart(2)} | ${r.name.padEnd(45)} | ${String(r.duration).padStart(6)}ms | ${r.detail || ""}`,
    );
  });
  console.log("  ─────────────────────────────────────────────────────────\n");

  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
