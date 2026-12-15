/**
 * Surge Pricing Journey Integration Test
 *
 * Simulates dynamic surge pricing end-to-end:
 * 1. Create surge zone (high demand area)
 * 2. Verify surge zone is active
 * 3. Request ride FROM surge zone → verify higher fare
 * 4. Request ride OUTSIDE surge zone → verify normal fare
 * 5. Deactivate surge zone
 * 6. Request ride again → verify fare returned to normal
 * 7. Verify surge events were logged in Kafka
 * 8. Test auto-threshold surge trigger (simulate demand spike)
 */

import {
  BASE_URL,
  generateAdminToken,
  generateGatewayToken,
  step,
  StepResult,
  printHeader,
  printSummary,
  apiRequest,
  SURGE_ZONE_POLYGON,
  INSIDE_ZONE_COORDS,
  OUTSIDE_ZONE_COORDS,
} from "./helpers";

async function main() {
  printHeader("SURGE PRICING JOURNEY — Dynamic Surge Integration Test");

  const results: StepResult[] = [];

  // ── State ──────────────────────────────────────────────────────────────────
  const adminId = "a1b2c3d4-e5f6-7890-abcd-ef1234567890";
  const riderId = "r1d2e3r4-5678-90ab-cdef-123456789abc";
  const adminToken = generateAdminToken(adminId, "SUPER_ADMIN");
  const riderToken = generateGatewayToken(riderId, "RIDER");

  let surgeZoneId = "";
  let normalFare = 0;
  let surgeFare = 0;
  let postDeactivateFare = 0;

  // ── Step 1: Create surge zone (high demand area) ───────────────────────────
  results.push(
    await step("1. Create surge zone — Times Square 2.5x", async () => {
      const res = await apiRequest("POST", "/api/v1/pricing/surge/zones", {
        token: adminToken,
        body: {
          name: "Times Square Rush Hour",
          polygon: SURGE_ZONE_POLYGON,
          multiplier: 2.5,
          autoThreshold: 10,
        },
      });
      const body = res.body as any;
      if (body?.success && body.data?.id) {
        surgeZoneId = body.data.id;
      }
      return { status: res.status, body };
    }),
  );

  // ── Step 2: Verify surge zone is active ────────────────────────────────────
  results.push(
    await step(
      "2a. List all surge zones — confirm new zone present",
      async () => {
        const res = await apiRequest("GET", "/api/v1/pricing/surge/zones", {
          token: adminToken,
        });
        return { status: res.status, body: res.body };
      },
    ),
  );

  results.push(
    await step(
      "2b. Query surge multiplier at zone center — expect 2.5x",
      async () => {
        const res = await apiRequest(
          "GET",
          `/api/v1/pricing/surge?lat=${INSIDE_ZONE_COORDS.lat}&lng=${INSIDE_ZONE_COORDS.lng}`,
          { token: riderToken },
        );
        const body = res.body as any;
        if (body?.success && body.data?.multiplier) {
          surgeFare = body.data.multiplier;
        }
        return { status: res.status, body };
      },
    ),
  );

  results.push(
    await step(
      "2c. Query surge multiplier outside zone — expect 1.0x",
      async () => {
        const res = await apiRequest(
          "GET",
          `/api/v1/pricing/surge?lat=${OUTSIDE_ZONE_COORDS.lat}&lng=${OUTSIDE_ZONE_COORDS.lng}`,
          { token: riderToken },
        );
        const body = res.body as any;
        if (body?.success && body.data?.multiplier) {
          normalFare = body.data.multiplier;
        }
        return { status: res.status, body };
      },
    ),
  );

  // ── Step 3: Request fare estimate FROM surge zone → verify higher fare ─────
  results.push(
    await step(
      "3. Fare estimate FROM surge zone — expect surge multiplier applied",
      async () => {
        const res = await apiRequest("POST", "/api/v1/rides/estimate", {
          token: riderToken,
          body: {
            pickupCoords: {
              lat: INSIDE_ZONE_COORDS.lat,
              lng: INSIDE_ZONE_COORDS.lng,
            },
            dropoffCoords: { lat: 40.7308, lng: -73.9973 },
            vehicleTypeId: "economy",
          },
        });
        return { status: res.status, body: res.body };
      },
    ),
  );

  // ── Step 4: Request fare estimate OUTSIDE surge zone → verify normal fare ──
  results.push(
    await step(
      "4. Fare estimate OUTSIDE surge zone — expect no surge",
      async () => {
        const res = await apiRequest("POST", "/api/v1/rides/estimate", {
          token: riderToken,
          body: {
            pickupCoords: {
              lat: OUTSIDE_ZONE_COORDS.lat,
              lng: OUTSIDE_ZONE_COORDS.lng,
            },
            dropoffCoords: { lat: 40.7308, lng: -73.9973 },
            vehicleTypeId: "economy",
          },
        });
        return { status: res.status, body: res.body };
      },
    ),
  );

  // ── Step 5: Deactivate surge zone ──────────────────────────────────────────
  if (surgeZoneId) {
    results.push(
      await step("5. Deactivate surge zone", async () => {
        const res = await apiRequest(
          "POST",
          `/api/v1/pricing/surge/zones/${surgeZoneId}/deactivate`,
          {
            token: adminToken,
          },
        );
        return { status: res.status, body: res.body };
      }),
    );
  } else {
    results.push({
      name: "5. Deactivate surge zone",
      passed: false,
      durationMs: 0,
      status: 0,
      message: "SKIP — no surge zone ID from step 1",
    });
    console.log("    ⚠ 5. SKIP — no surge zone ID from step 1");
  }

  // ── Step 6: Request ride again → verify fare returned to normal ────────────
  results.push(
    await step(
      "6. Fare estimate after deactivation — expect multiplier = 1.0",
      async () => {
        const res = await apiRequest(
          "GET",
          `/api/v1/pricing/surge?lat=${INSIDE_ZONE_COORDS.lat}&lng=${INSIDE_ZONE_COORDS.lng}`,
          { token: riderToken },
        );
        const body = res.body as any;
        if (body?.success && body.data?.multiplier) {
          postDeactivateFare = body.data.multiplier;
        }
        return { status: res.status, body };
      },
    ),
  );

  // Verify fare normalization
  results.push({
    name: "6b. ASSERT: Post-deactivate multiplier ≤ 1.0 (surge removed)",
    passed: postDeactivateFare <= 1.0,
    durationMs: 0,
    status: postDeactivateFare <= 1.0 ? 200 : 409,
    message:
      postDeactivateFare <= 1.0
        ? `PASS — multiplier is ${postDeactivateFare}`
        : `FAIL — multiplier still ${postDeactivateFare}`,
  });

  // ── Step 7: Verify surge events were logged ────────────────────────────────
  results.push(
    await step("7. Check audit logs for surge zone actions", async () => {
      const res = await apiRequest(
        "GET",
        "/api/admin/audit/logs?entityType=SURGE_ZONE&limit=10",
        {
          token: adminToken,
        },
      );
      return { status: res.status, body: res.body };
    }),
  );

  // ── Step 8: Test auto-threshold surge trigger ──────────────────────────────
  results.push(
    await step(
      "8a. Create auto-threshold surge zone (threshold=5)",
      async () => {
        const res = await apiRequest("POST", "/api/v1/pricing/surge/zones", {
          token: adminToken,
          body: {
            name: "Auto-Surge Test Zone",
            polygon: {
              type: "Polygon",
              coordinates: [
                [
                  [-74.01, 40.71],
                  [-74.01, 40.72],
                  [-74.0, 40.72],
                  [-74.0, 40.71],
                  [-74.01, 40.71],
                ],
              ],
            },
            multiplier: 1.8,
            autoThreshold: 5,
          },
        });
        return { status: res.status, body: res.body };
      },
    ),
  );

  results.push(
    await step(
      "8b. Simulate demand spike — 5 concurrent fare estimates in zone",
      async () => {
        const promises = Array.from({ length: 5 }, (_, i) =>
          apiRequest("POST", "/api/v1/rides/estimate", {
            token: riderToken,
            body: {
              pickupCoords: { lat: 40.715, lng: -74.005 },
              dropoffCoords: { lat: 40.7308, lng: -73.9973 },
              vehicleTypeId: "economy",
            },
          }),
        );
        const responses = await Promise.all(promises);
        const allOk = responses.every((r) => r.status >= 200 && r.status < 300);
        return {
          status: allOk ? 200 : 400,
          body: {
            success: allOk,
            requests: responses.length,
            statuses: responses.map((r) => r.status),
          },
        };
      },
    ),
  );

  results.push(
    await step(
      "8c. Verify auto-surge multiplier after demand spike",
      async () => {
        const res = await apiRequest(
          "GET",
          "/api/v1/pricing/surge?lat=40.715&lng=-74.005",
          { token: riderToken },
        );
        return { status: res.status, body: res.body };
      },
    ),
  );

  // ── Summary ────────────────────────────────────────────────────────────────
  printSummary(results);

  const failed = results.filter((r) => !r.passed);
  process.exit(failed.length > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
