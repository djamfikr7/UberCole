#!/usr/bin/env node

/**
 * Admin Dashboard Simulator for InDrive02
 * Real-time monitoring and control simulation
 */

const axios = require("axios");
const WebSocket = require("ws");

const API_GATEWAY = process.env.API_GATEWAY || "http://localhost:3000";
const WS_ENDPOINT = process.env.WS_ENDPOINT || "ws://localhost:3007";

class AdminDashboard {
  constructor() {
    this.token = null;
    this.ws = null;
    this.metrics = {
      activeRides: 0,
      onlineDrivers: 0,
      pendingRequests: 0,
      completedRides: 0,
      cancelledRides: 0,
      totalRevenue: 0,
      averageWaitTime: 0,
      systemHealth: "GOOD",
    };
    this.alerts = [];
    this.isRunning = false;
  }

  async authenticate() {
    try {
      console.log("[Admin] Authenticating...");
      await axios.post(`${API_GATEWAY}/auth/login`, {
        phone: "+19999999999",
        role: "admin",
      });

      const verifyResponse = await axios.post(`${API_GATEWAY}/auth/verify`, {
        phone: "+19999999999",
        otp: "123456",
        deviceId: "admin-dashboard",
      });

      this.token = verifyResponse.data.token;
      console.log("[Admin] ✅ Authenticated");

      await this.connectWebSocket();
      return true;
    } catch (error) {
      console.error("[Admin] ❌ Authentication failed:", error.message);
      return false;
    }
  }

  async connectWebSocket() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(`${WS_ENDPOINT}?token=${this.token}`);

      this.ws.on("open", () => {
        console.log("[Admin] ✅ WebSocket connected");
        resolve();
      });

      this.ws.on("message", (data) => {
        const message = JSON.parse(data);
        this.handleEvent(message);
      });

      this.ws.on("error", (error) => {
        console.error("[Admin] WebSocket error:", error.message);
      });
    });
  }

  handleEvent(message) {
    switch (message.type) {
      case "ride.requested":
        this.metrics.pendingRequests++;
        this.addAlert("info", `New ride requested: ${message.rideId}`);
        break;

      case "ride.matched":
        this.metrics.pendingRequests--;
        this.metrics.activeRides++;
        break;

      case "ride.status_changed":
        if (message.newStatus === "RIDE_COMPLETED") {
          this.metrics.activeRides--;
          this.metrics.completedRides++;
        } else if (message.newStatus === "CANCELLED") {
          this.metrics.pendingRequests = Math.max(
            0,
            this.metrics.pendingRequests - 1,
          );
          this.metrics.activeRides = Math.max(0, this.metrics.activeRides - 1);
          this.metrics.cancelledRides++;
        }
        break;

      case "driver.location_updated":
        // Track driver movement
        break;

      case "fraud.detected":
        this.addAlert(
          "warning",
          `Fraud alert: User ${message.userId}`,
          message,
        );
        break;

      case "system.overload":
        this.metrics.systemHealth = "WARNING";
        this.addAlert("critical", "System overload detected!");
        break;
    }
  }

  addAlert(level, message, data = null) {
    const alert = {
      id: Date.now(),
      level,
      message,
      data,
      timestamp: new Date().toISOString(),
    };
    this.alerts.unshift(alert);

    // Keep only last 50 alerts
    if (this.alerts.length > 50) {
      this.alerts.pop();
    }

    // Log alert
    const colors = {
      info: "\x1b[36m", // Cyan
      warning: "\x1b[33m", // Yellow
      critical: "\x1b[31m", // Red
      reset: "\x1b[0m",
    };

    console.log(
      `${colors[level]}[${level.toUpperCase()}]${colors.reset} ${message}`,
    );
  }

  async startMonitoring() {
    console.log("\n📊 Starting Admin Dashboard monitoring...\n");
    this.isRunning = true;

    // Initial data fetch
    await this.refreshData();

    // Update metrics every 10 seconds
    const updateInterval = setInterval(async () => {
      if (!this.isRunning) {
        clearInterval(updateInterval);
        return;
      }
      await this.refreshData();
    }, 10000);

    // Print dashboard every 30 seconds
    const displayInterval = setInterval(() => {
      if (!this.isRunning) {
        clearInterval(displayInterval);
        return;
      }
      this.printDashboard();
    }, 30000);
  }

  async refreshData() {
    try {
      // Get active rides
      const ridesResponse = await axios.get(
        `${API_GATEWAY}/rides/admin/active`,
        { headers: { Authorization: `Bearer ${this.token}` } },
      );
      this.metrics.activeRides = ridesResponse.data.length;

      // Get driver stats from geo service
      const nearbyResponse = await axios.get(
        `${API_GATEWAY}/geo/nearby?latitude=40.7580&longitude=-73.9855&radius=50`,
        { headers: { Authorization: `Bearer ${this.token}` } },
      );
      this.metrics.onlineDrivers = nearbyResponse.data?.drivers?.length || 0;

      // Get trust & safety metrics
      const riskResponse = await axios
        .get(`${API_GATEWAY}/trust-safety/metrics`, {
          headers: { Authorization: `Bearer ${this.token}` },
        })
        .catch(() => ({ data: null }));

      if (riskResponse.data) {
        // Process risk metrics
      }
    } catch (error) {
      // Silently handle errors to keep dashboard running
    }
  }

  printDashboard() {
    console.clear();
    console.log(
      "╔════════════════════════════════════════════════════════════════╗",
    );
    console.log(
      "║           InDrive02 Admin Dashboard - Live Metrics            ║",
    );
    console.log(
      "╚════════════════════════════════════════════════════════════════╝",
    );
    console.log();

    // System Health
    const healthColor =
      this.metrics.systemHealth === "GOOD"
        ? "\x1b[32m"
        : this.metrics.systemHealth === "WARNING"
          ? "\x1b[33m"
          : "\x1b[31m";
    console.log(
      `System Health: ${healthColor}${this.metrics.systemHealth}\x1b[0m`,
    );
    console.log();

    // Key Metrics
    console.log("📊 Key Metrics");
    console.log("─".repeat(64));
    console.log(`Active Rides:        ${this.metrics.activeRides}`);
    console.log(`Online Drivers:      ${this.metrics.onlineDrivers}`);
    console.log(`Pending Requests:    ${this.metrics.pendingRequests}`);
    console.log(`Completed Rides:     ${this.metrics.completedRides}`);
    console.log(`Cancelled Rides:     ${this.metrics.cancelledRides}`);
    console.log(`Completion Rate:     ${this.getCompletionRate()}%`);
    console.log();

    // Recent Alerts
    console.log("🔔 Recent Alerts (Last 10)");
    console.log("─".repeat(64));
    const recentAlerts = this.alerts.slice(0, 10);
    if (recentAlerts.length === 0) {
      console.log("No recent alerts");
    } else {
      recentAlerts.forEach((alert) => {
        const time = new Date(alert.timestamp).toLocaleTimeString();
        console.log(`[${time}] ${alert.level.toUpperCase()}: ${alert.message}`);
      });
    }
    console.log();

    console.log("Press Ctrl+C to stop monitoring");
    console.log();
  }

  getCompletionRate() {
    const total = this.metrics.completedRides + this.metrics.cancelledRides;
    if (total === 0) return 0;
    return ((this.metrics.completedRides / total) * 100).toFixed(1);
  }

  async performAdminActions() {
    // Simulate various admin actions
    const actions = [
      () => this.viewActiveRides(),
      () => this.viewDriverStatus(),
      () => this.viewTrustScores(),
      () => this.simulateIntervention(),
    ];

    while (this.isRunning) {
      await this.delay(60000); // Every minute
      if (!this.isRunning) break;

      const action = actions[Math.floor(Math.random() * actions.length)];
      await action();
    }
  }

  async viewActiveRides() {
    try {
      const response = await axios.get(`${API_GATEWAY}/rides/admin/active`, {
        headers: { Authorization: `Bearer ${this.token}` },
      });
      console.log(`[Admin] Viewed ${response.data.length} active rides`);
    } catch (error) {
      console.error("[Admin] Failed to fetch active rides");
    }
  }

  async viewDriverStatus() {
    console.log(
      `[Admin] Checking driver status: ${this.metrics.onlineDrivers} online`,
    );
  }

  async viewTrustScores() {
    try {
      const response = await axios.get(
        `${API_GATEWAY}/trust-safety/risk-profiles`,
        { headers: { Authorization: `Bearer ${this.token}` } },
      );
      console.log(`[Admin] Viewed ${response.data?.length || 0} risk profiles`);
    } catch (error) {
      // Service might not be fully implemented
    }
  }

  async simulateIntervention() {
    // Simulate admin manually intervening in a ride
    if (this.metrics.activeRides > 0 && Math.random() < 0.1) {
      console.log("[Admin] 🔧 Simulating manual ride intervention");
      this.addAlert("info", "Admin manually reviewed ride status");
    }
  }

  stop() {
    this.isRunning = false;
    if (this.ws) {
      this.ws.close();
    }
  }

  delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

// CLI Interface
async function main() {
  console.log("╔════════════════════════════════════════╗");
  console.log("║   InDrive02 Admin Dashboard           ║");
  console.log("╚════════════════════════════════════════╝\n");

  const dashboard = new AdminDashboard();

  try {
    const success = await dashboard.authenticate();
    if (!success) {
      console.error("Failed to authenticate admin");
      process.exit(1);
    }

    // Start monitoring and actions in parallel
    await Promise.all([
      dashboard.startMonitoring(),
      dashboard.performAdminActions(),
    ]);
  } catch (error) {
    console.error("Dashboard error:", error);
  } finally {
    dashboard.stop();
    console.log("\n✅ Admin dashboard stopped");
    process.exit(0);
  }
}

// Handle graceful shutdown
process.on("SIGINT", () => {
  console.log("\n\n🛑 Stopping admin dashboard...");
  process.exit(0);
});

if (require.main === module) {
  main();
}

module.exports = { AdminDashboard };
