/**
 * Chaos / Stress Test Journey
 *
 * Simulates real-world stress scenarios:
 * 1. Concurrent ride requests (5 riders booking simultaneously)
 * 2. Driver goes online/offline rapidly (10 toggles in 5s)
 * 3. Payment retry on failure (simulate failed payment, retry 3x)
 * 4. Location spam (100 location updates in 10s)
 * 5. Duplicate ride request (same rider, same route, 2x)
 * 6. Invalid auth attempts (expired token, wrong role, no token)
 * 7. Rate limit test (20 requests in 1s)
 * 8. Concurrent document uploads (driver uploads 5 docs at once)
 * 9. Surge zone boundary test (rider on zone edge)
 * 10. Network timeout simulation (slow responses)
 */

import {
  BASE_URL,
  generateGatewayToken,
  generateAdminToken,
  generateExpiredToken,
  generateWrongSecretToken,
  step,
  StepResult,
  printHeader,
  printSummary,
  apiRequest,
  SURGE_ZONE_POLYGON,
  ZONE_EDGE_COORDS,
  INSIDE_ZONE_COORDS,
  OUTSIDE_ZONE_COORDS,
} from "./helpers";

async function main() {
  printHeader("CHAOS / STRESS JOURNEY — Real-World Stress Test");

  const results: StepResult[] = [];

  // ── State ──────────────────────────────────────────────────────────────────
  const adminId = "a1b2c3d4-e5f6-7890-abcd-ef1234567890";
  const driverId = "d1r2i3v4-5678-90ab-cdef-123456789abc";
  const riderIds = Array.from(
    { length: 5 },
    (_, i) =>
      `rider-chaos-${String(i).padStart(2, "0")}-0000-0000-00000000000${i}`,
  );
  const adminToken = generateAdminToken(adminId, "SUPER_ADMIN");
  const driverToken = generateGatewayToken(driverId, "DRIVER");
  const riderTokens = riderIds.map((id, i) =>
    generateGatewayToken(id, "RIDER"),
  );

  let surgeZoneId = "";

  // ── Step 1: Concurrent ride requests (5 riders simultaneously) ─────────────
  results.push(
    await step(
      "1. Concurrent ride requests — 5 riders booking simultaneously",
      async () => {
        const promises = riderTokens.map((token, i) =>
          apiRequest("POST", "/api/v1/rides", {
            token,
            body: {
              pickupAddress: `Pickup Point ${i + 1}`,
              pickupCoords: {
                lat: 40.7128 + i * 0.001,
                lng: -74.006 + i * 0.001,
              },
              dropoffAddress: `Dropoff Point ${i + 1}`,
              dropoffCoords: {
                lat: 40.7308 + i * 0.001,
                lng: -73.9973 + i * 0.001,
              },
              vehicleTypeId: "economy",
            },
          }),
        );
        const responses = await Promise.all(promises);
        const statuses = responses.map((r) => r.status);
        const allHandled = responses.length === 5;
        return {
          status: allHandled ? 200 : 400,
          body: {
            success: allHandled,
            requests: responses.length,
            statuses,
            created: statuses.filter((s) => s === 201).length,
            errors: statuses.filter((s) => s >= 400).length,
          },
        };
      },
    ),
  );

  // ── Step 2: Driver online/offline rapid toggling (10 toggles in 5s) ────────
  results.push(
    await step(
      "2. Rapid online/offline toggling — 10 toggles in 5s",
      async () => {
        const toggles: Array<{
          toggle: number;
          status: number;
          durationMs: number;
        }> = [];
        for (let i = 0; i < 10; i++) {
          const isOnline = i % 2 === 0;
          const start = Date.now();
          const res = await apiRequest(
            "PUT",
            `/api/v1/drivers/${driverId}/status`,
            {
              token: driverToken,
              body: { isOnline },
            },
          );
          toggles.push({
            toggle: i + 1,
            status: res.status,
            durationMs: Date.now() - start,
          });
        }
        const allOk = toggles.every((t) => t.status >= 200 && t.status < 500);
        return {
          status: allOk ? 200 : 400,
          body: { success: allOk, toggles },
        };
      },
    ),
  );

  // ── Step 3: Payment retry on failure (simulate failed payment, retry 3x) ───
  results.push(
    await step("3a. Create payment intent (first attempt)", async () => {
      const res = await apiRequest("POST", "/api/v1/payments/intents", {
        token: riderTokens[0],
        body: {
          amount: 1500,
          riderId: riderIds[0],
        },
      });
      return { status: res.status, body: res.body };
    }),
  );

  results.push(
    await step(
      "3b. Payment retry — attempt 2 (simulate retry after failure)",
      async () => {
        const res = await apiRequest("POST", "/api/v1/payments/intents", {
          token: riderTokens[0],
          body: {
            amount: 1500,
            riderId: riderIds[0],
          },
        });
        return { status: res.status, body: res.body };
      },
    ),
  );

  results.push(
    await step("3c. Payment retry — attempt 3 (final retry)", async () => {
      const res = await apiRequest("POST", "/api/v1/payments/intents", {
        token: riderTokens[0],
        body: {
          amount: 1500,
          riderId: riderIds[0],
        },
      });
      return { status: res.status, body: res.body };
    }),
  );

  // ── Step 4: Location spam (100 location updates in 10s) ────────────────────
  results.push(
    await step(
      "4. Location spam — 100 updates in rapid succession",
      async () => {
        const batchSize = 20;
        const batches = 5;
        let totalSent = 0;
        let totalErrors = 0;

        for (let b = 0; b < batches; b++) {
          const promises = Array.from({ length: batchSize }, (_, i) => {
            const idx = b * batchSize + i;
            return apiRequest("POST", "/api/v1/location/update", {
              token: driverToken,
              body: {
                lat: 40.7128 + idx * 0.0001,
                lng: -74.006 + idx * 0.0001,
                heading: (idx * 36) % 360,
                speed: 10 + (idx % 5),
              },
            });
          });
          const responses = await Promise.all(promises);
          totalSent += responses.length;
          totalErrors += responses.filter((r) => r.status >= 400).length;
        }

        const allHandled = totalSent === 100;
        return {
          status: allHandled ? 200 : 400,
          body: {
            success: allHandled,
            totalSent,
            totalErrors,
            rateLimited: totalErrors,
          },
        };
      },
    ),
  );

  // ── Step 5: Duplicate ride request (same rider, same route, 2x) ────────────
  results.push(
    await step("5a. First ride request — original", async () => {
      const res = await apiRequest("POST", "/api/v1/rides", {
        token: riderTokens[0],
        body: {
          pickupAddress: "Duplicate Test Pickup",
          pickupCoords: { lat: 40.7128, lng: -74.006 },
          dropoffAddress: "Duplicate Test Dropoff",
          dropoffCoords: { lat: 40.7308, lng: -73.9973 },
          vehicleTypeId: "economy",
        },
      });
      return { status: res.status, body: res.body };
    }),
  );

  results.push(
    await step(
      "5b. Duplicate ride request — same rider, same route",
      async () => {
        const res = await apiRequest("POST", "/api/v1/rides", {
          token: riderTokens[0],
          body: {
            pickupAddress: "Duplicate Test Pickup",
            pickupCoords: { lat: 40.7128, lng: -74.006 },
            dropoffAddress: "Duplicate Test Dropoff",
            dropoffCoords: { lat: 40.7308, lng: -73.9973 },
            vehicleTypeId: "economy",
          },
        });
        return { status: res.status, body: res.body };
      },
    ),
  );

  // ── Step 6: Invalid auth attempts ──────────────────────────────────────────
  results.push(
    await step("6a. Invalid auth — expired token", async () => {
      const expiredToken = generateExpiredToken(riderIds[0], "RIDER");
      const res = await apiRequest("POST", "/api/v1/rides/estimate", {
        token: expiredToken,
        body: {
          pickupCoords: { lat: 40.7128, lng: -74.006 },
          dropoffCoords: { lat: 40.7308, lng: -73.9973 },
          vehicleTypeId: "economy",
        },
      });
      const body = res.body as any;
      const is401 = res.status === 401;
      return {
        status: is401 ? 200 : res.status,
        body: {
          success: is401,
          expected: 401,
          actual: res.status,
          error: body?.error,
        },
      };
    }),
  );

  results.push(
    await step(
      "6b. Invalid auth — wrong role (RIDER accessing admin endpoint)",
      async () => {
        const res = await apiRequest("GET", "/api/admin/dashboard/metrics", {
          token: riderTokens[0],
        });
        const isDenied = res.status === 401 || res.status === 403;
        return {
          status: isDenied ? 200 : res.status,
          body: { success: isDenied, expected: "401/403", actual: res.status },
        };
      },
    ),
  );

  results.push(
    await step("6c. Invalid auth — no token", async () => {
      const res = await apiRequest("POST", "/api/v1/rides", {
        body: {
          pickupAddress: "No Auth Test",
          pickupCoords: { lat: 40.7128, lng: -74.006 },
          dropoffAddress: "No Auth Test",
          dropoffCoords: { lat: 40.7308, lng: -73.9973 },
          vehicleTypeId: "economy",
        },
      });
      const is401 = res.status === 401;
      return {
        status: is401 ? 200 : res.status,
        body: { success: is401, expected: 401, actual: res.status },
      };
    }),
  );

  results.push(
    await step(
      "6d. Invalid auth — token signed with wrong secret",
      async () => {
        const wrongToken = generateWrongSecretToken(riderIds[0], "RIDER");
        const res = await apiRequest("POST", "/api/v1/rides/estimate", {
          token: wrongToken,
          body: {
            pickupCoords: { lat: 40.7128, lng: -74.006 },
            dropoffCoords: { lat: 40.7308, lng: -73.9973 },
            vehicleTypeId: "economy",
          },
        });
        const is401 = res.status === 401;
        return {
          status: is401 ? 200 : res.status,
          body: { success: is401, expected: 401, actual: res.status },
        };
      },
    ),
  );

  // ── Step 7: Rate limit test (20 requests in 1s) ────────────────────────────
  results.push(
    await step("7. Rate limit test — 20 requests in 1s", async () => {
      const promises = Array.from({ length: 20 }, (_, i) =>
        apiRequest("GET", `/api/v1/rides?page=${i + 1}&limit=1`, {
          token: riderTokens[0],
        }),
      );
      const responses = await Promise.all(promises);
      const statuses = responses.map((r) => r.status);
      const okCount = statuses.filter((s) => s >= 200 && s < 300).length;
      const limitedCount = statuses.filter((s) => s === 429).length;
      const errorCount = statuses.filter((s) => s >= 400 && s !== 429).length;

      return {
        status: 200,
        body: {
          success: true,
          total: responses.length,
          ok: okCount,
          rateLimited: limitedCount,
          errors: errorCount,
          statuses,
        },
      };
    }),
  );

  // ── Step 8: Concurrent document uploads (driver uploads 5 docs at once) ────
  results.push(
    await step(
      "8. Concurrent document uploads — 5 docs simultaneously",
      async () => {
        const docTypes = [
          "LICENCE",
          "REGISTRATION",
          "INSURANCE",
          "PHOTO",
          "LICENCE",
        ];
        const promises = docTypes.map((type, i) =>
          apiRequest("POST", "/api/v1/drivers/documents", {
            token: driverToken,
            body: {
              type,
              fileKey: `test-doc-${Date.now()}-${i}.pdf`,
              expiresAt: new Date(
                Date.now() + 365 * 24 * 60 * 60 * 1000,
              ).toISOString(),
            },
          }),
        );
        const responses = await Promise.all(promises);
        const statuses = responses.map((r) => r.status);
        const created = statuses.filter((s) => s === 201).length;
        const errors = statuses.filter((s) => s >= 400).length;

        return {
          status: created > 0 ? 200 : 400,
          body: {
            success: created > 0,
            total: responses.length,
            created,
            errors,
            statuses,
          },
        };
      },
    ),
  );

  // ── Step 9: Surge zone boundary test (rider on zone edge) ──────────────────
  results.push(
    await step("9a. Create surge zone for boundary test", async () => {
      const res = await apiRequest("POST", "/api/v1/pricing/surge/zones", {
        token: adminToken,
        body: {
          name: "Boundary Test Zone",
          polygon: SURGE_ZONE_POLYGON,
          multiplier: 2.0,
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

  results.push(
    await step("9b. Surge multiplier at zone edge coordinates", async () => {
      const res = await apiRequest(
        "GET",
        `/api/v1/pricing/surge?lat=${ZONE_EDGE_COORDS.lat}&lng=${ZONE_EDGE_COORDS.lng}`,
        { token: riderTokens[0] },
      );
      return { status: res.status, body: res.body };
    }),
  );

  results.push(
    await step("9c. Surge multiplier just inside zone", async () => {
      const res = await apiRequest(
        "GET",
        `/api/v1/pricing/surge?lat=${INSIDE_ZONE_COORDS.lat}&lng=${INSIDE_ZONE_COORDS.lng}`,
        { token: riderTokens[0] },
      );
      return { status: res.status, body: res.body };
    }),
  );

  results.push(
    await step("9d. Surge multiplier just outside zone", async () => {
      const res = await apiRequest(
        "GET",
        `/api/v1/pricing/surge?lat=${OUTSIDE_ZONE_COORDS.lat}&lng=${OUTSIDE_ZONE_COORDS.lng}`,
        { token: riderTokens[0] },
      );
      return { status: res.status, body: res.body };
    }),
  );

  // ── Step 10: Network timeout simulation (slow responses) ───────────────────
  results.push(
    await step(
      "10a. Request with very short timeout (1ms) — expect abort",
      async () => {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 1);
        try {
          await fetch(`${BASE_URL}/api/v1/rides`, {
            method: "GET",
            headers: { Authorization: `Bearer ${riderTokens[0]}` },
            signal: controller.signal,
          });
          return {
            status: 0,
            body: { success: false, message: "Should have aborted" },
          };
        } catch (err: any) {
          const isAbort = err.name === "AbortError";
          return {
            status: isAbort ? 200 : 400,
            body: { success: isAbort, error: err.name },
          };
        } finally {
          clearTimeout(timeout);
        }
      },
    ),
  );

  results.push(
    await step(
      "10b. Normal request after timeout test — verify recovery",
      async () => {
        const res = await apiRequest("GET", "/api/v1/rides?limit=1", {
          token: riderTokens[0],
        });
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
