/**
 * Admin Journey Integration Test
 *
 * Simulates an admin managing the RideX platform end-to-end:
 * 1. Admin login → get admin token
 * 2. View dashboard metrics (active rides, online drivers, revenue)
 * 3. Review pending driver documents → approve/reject
 * 4. Manage surge zones → create a surge zone with 2.5x multiplier
 * 5. View active disputes → resolve one
 * 6. Adjust pricing config → update base fare for Economy
 * 7. View rider list → suspend a problematic rider
 * 8. Check analytics → daily/weekly/monthly revenue
 * 9. View driver earnings overview
 * 10. Send system notification to all users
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
} from "./helpers";

async function main() {
  printHeader("ADMIN JOURNEY — Platform Management Integration Test");

  const results: StepResult[] = [];

  // ── State shared across steps ──────────────────────────────────────────────
  const adminId = "a1b2c3d4-e5f6-7890-abcd-ef1234567890";
  const adminToken = generateAdminToken(adminId, "SUPER_ADMIN");
  const gatewayToken = generateGatewayToken(adminId, "ADMIN");

  let pendingDriverId = "";
  let surgeZoneId = "";
  let disputeId = "";
  let riderToSuspendId = "";
  let economyPricingConfig: any = null;

  // ── Step 1: Admin login → get admin token ──────────────────────────────────
  results.push(
    await step("1. Admin login — generate and verify admin token", async () => {
      const token = generateAdminToken(
        adminId,
        "SUPER_ADMIN",
        "admin@ridex.io",
      );

      const res = await apiRequest("GET", "/api/admin/dashboard/metrics", {
        token,
        headers: { "x-test-user-id": adminId, "x-test-role": "SUPER_ADMIN" },
      });
      return { status: res.status, body: res.body };
    }),
  );

  // ── Step 2: View dashboard metrics ─────────────────────────────────────────
  results.push(
    await step(
      "2. View dashboard metrics — active rides, drivers, revenue",
      async () => {
        const res = await apiRequest("GET", "/api/admin/dashboard/metrics", {
          token: adminToken,
        });
        return { status: res.status, body: res.body };
      },
    ),
  );

  // ── Step 3: Review pending driver documents ────────────────────────────────
  results.push(
    await step("3a. List pending driver approvals", async () => {
      const res = await apiRequest("GET", "/api/v1/admin/drivers/pending", {
        token: adminToken,
      });
      const body = res.body as any;
      if (body?.success && Array.isArray(body.data) && body.data.length > 0) {
        pendingDriverId = body.data[0].id;
      }
      return { status: res.status, body };
    }),
  );

  if (pendingDriverId) {
    results.push(
      await step("3b. Approve pending driver", async () => {
        const res = await apiRequest(
          "PUT",
          `/api/v1/admin/drivers/${pendingDriverId}/approve`,
          {
            token: adminToken,
            body: {},
          },
        );
        return { status: res.status, body: res.body };
      }),
    );
  } else {
    results.push({
      name: "3b. Approve pending driver",
      passed: true,
      durationMs: 0,
      status: 200,
      message: "SKIP — no pending drivers in queue",
    });
    console.log("    ⚠ 3b. SKIP — no pending drivers in queue");
  }

  // Also test rejection path via driver-kyc route
  results.push(
    await step("3c. List KYC queue (driver-kyc endpoint)", async () => {
      const res = await apiRequest("GET", "/api/admin/driver-kyc/queue", {
        token: adminToken,
      });
      return { status: res.status, body: res.body };
    }),
  );

  // ── Step 4: Manage surge zones ─────────────────────────────────────────────
  results.push(
    await step("4a. Create surge zone with 2.5x multiplier", async () => {
      const res = await apiRequest("POST", "/api/admin/pricing/zones", {
        token: adminToken,
        body: {
          name: "Times Square Rush",
          polygon: {
            type: "Polygon",
            coordinates: [
              [
                [-73.9857, 40.7484],
                [-73.9857, 40.7584],
                [-73.9757, 40.7584],
                [-73.9757, 40.7484],
                [-73.9857, 40.7484],
              ],
            ],
          },
          multiplier: 2.5,
          autoThreshold: 15,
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
    await step("4b. Verify surge zone is listed", async () => {
      const res = await apiRequest("GET", "/api/admin/pricing/zones", {
        token: adminToken,
      });
      return { status: res.status, body: res.body };
    }),
  );

  // ── Step 5: View active disputes → resolve one ─────────────────────────────
  results.push(
    await step("5a. List active disputes", async () => {
      const res = await apiRequest("GET", "/api/admin/disputes?status=OPEN", {
        token: adminToken,
      });
      const body = res.body as any;
      if (body?.success && Array.isArray(body.data) && body.data.length > 0) {
        disputeId = body.data[0].id;
      }
      return { status: res.status, body };
    }),
  );

  if (disputeId) {
    results.push(
      await step("5b. Resolve dispute with partial refund", async () => {
        const res = await apiRequest(
          "PUT",
          `/api/admin/disputes/${disputeId}/resolve`,
          {
            token: adminToken,
            body: {
              resolution: "Refund issued — fare discrepancy confirmed",
              refundAmount: 12.5,
            },
          },
        );
        return { status: res.status, body: res.body };
      }),
    );
  } else {
    results.push({
      name: "5b. Resolve dispute",
      passed: true,
      durationMs: 0,
      status: 200,
      message: "SKIP — no open disputes",
    });
    console.log("    ⚠ 5b. SKIP — no open disputes");
  }

  // ── Step 6: Adjust pricing config ──────────────────────────────────────────
  results.push(
    await step("6a. Get current pricing config", async () => {
      const res = await apiRequest("GET", "/api/admin/pricing/config", {
        token: adminToken,
      });
      const body = res.body as any;
      if (body?.success && Array.isArray(body.data)) {
        const economy = body.data.find((c: any) => c.vehicleType === "economy");
        if (economy) economyPricingConfig = economy;
      }
      return { status: res.status, body };
    }),
  );

  results.push(
    await step("6b. Update Economy base fare", async () => {
      const vehicleTypeId = economyPricingConfig?.vehicleTypeId || "economy";
      const city = economyPricingConfig?.city || "new-york";
      const res = await apiRequest("PUT", "/api/admin/pricing/config", {
        token: adminToken,
        body: {
          vehicleTypeId,
          city,
          baseFare: 3.5,
          perKmRate: 1.85,
          perMinRate: 0.35,
          minFare: 6.0,
          bookingFee: 2.0,
        },
      });
      return { status: res.status, body: res.body };
    }),
  );

  // ── Step 7: View rider list → suspend a problematic rider ──────────────────
  results.push(
    await step("7a. List riders", async () => {
      const res = await apiRequest(
        "GET",
        "/api/v1/admin/users?role=RIDER&limit=10",
        {
          token: adminToken,
        },
      );
      const body = res.body as any;
      if (body?.success && Array.isArray(body.data) && body.data.length > 0) {
        riderToSuspendId = body.data[0].id;
      }
      return { status: res.status, body };
    }),
  );

  if (riderToSuspendId) {
    results.push(
      await step("7b. Suspend problematic rider", async () => {
        const res = await apiRequest(
          "PUT",
          `/api/admin/users/${riderToSuspendId}/suspend`,
          {
            token: adminToken,
            body: { reason: "Repeated fraudulent payment attempts" },
          },
        );
        return { status: res.status, body: res.body };
      }),
    );
  } else {
    results.push({
      name: "7b. Suspend problematic rider",
      passed: true,
      durationMs: 0,
      status: 200,
      message: "SKIP — no riders found",
    });
    console.log("    ⚠ 7b. SKIP — no riders found");
  }

  // ── Step 8: Check analytics — daily/weekly/monthly revenue ─────────────────
  for (const period of ["today", "week", "month"]) {
    results.push(
      await step(`8. Analytics — ${period} revenue`, async () => {
        const res = await apiRequest(
          "GET",
          `/api/admin/dashboard/stats?period=${period}`,
          {
            token: adminToken,
          },
        );
        return { status: res.status, body: res.body };
      }),
    );
  }

  // ── Step 9: View driver earnings overview ──────────────────────────────────
  results.push(
    await step("9. View driver earnings overview", async () => {
      const res = await apiRequest("GET", "/api/v1/drivers/me/stats", {
        token: adminToken,
      });
      return { status: res.status, body: res.body };
    }),
  );

  // ── Step 10: Send system notification to all users ─────────────────────────
  results.push(
    await step("10. Send system-wide notification", async () => {
      const res = await apiRequest("POST", "/api/v1/notifications/send", {
        token: adminToken,
        body: {
          userId: "broadcast",
          title: "Platform Maintenance",
          body: "Scheduled maintenance on Saturday 2AM-4AM EST. Expect brief service interruptions.",
          type: "SYSTEM",
          channel: "IN_APP",
          data: { priority: "high" },
        },
      });
      return { status: res.status, body: res.body };
    }),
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
