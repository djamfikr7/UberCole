#!/usr/bin/env node

/**
 * Realistic Scenario Runner for InDrive02
 * Coordinates riders, drivers, and admin in realistic city scenarios
 */

const { RiderSimulationEngine } = require("./rider-simulator");
const { DriverSimulationEngine } = require("./driver-simulator");
const { AdminDashboard } = require("./admin-dashboard");

// Predefined realistic scenarios
const SCENARIOS = {
  morning_rush: {
    name: "Morning Rush Hour",
    description: "High demand from residential areas to business districts",
    duration: 600000, // 10 minutes
    riders: 50,
    drivers: 30,
    rideRequestInterval: 5000, // Every 5 seconds
    cancelProbability: 0.05,
    driverOnlineProbability: 0.9,
    peakHours: true,
  },

  lunch_time: {
    name: "Lunch Time",
    description: "Moderate demand, short trips around business districts",
    duration: 300000, // 5 minutes
    riders: 25,
    drivers: 20,
    rideRequestInterval: 10000,
    cancelProbability: 0.1,
    driverOnlineProbability: 0.7,
    peakHours: false,
  },

  evening_rush: {
    name: "Evening Rush Hour",
    description: "High demand from business to residential areas",
    duration: 600000,
    riders: 60,
    drivers: 35,
    rideRequestInterval: 4000,
    cancelProbability: 0.08,
    driverOnlineProbability: 0.95,
    peakHours: true,
  },

  weekend_leisure: {
    name: "Weekend Leisure",
    description: "Scattered demand across entertainment areas",
    duration: 480000, // 8 minutes
    riders: 30,
    drivers: 15,
    rideRequestInterval: 15000,
    cancelProbability: 0.15,
    driverOnlineProbability: 0.5,
    peakHours: false,
  },

  airport_transfer: {
    name: "Airport Transfer",
    description: "Long trips to/from airport with premium vehicles",
    duration: 300000,
    riders: 15,
    drivers: 10,
    rideRequestInterval: 20000,
    cancelProbability: 0.02,
    driverOnlineProbability: 0.8,
    premiumRides: true,
  },

  low_demand: {
    name: "Low Demand Period",
    description: "Late night with minimal activity",
    duration: 300000,
    riders: 8,
    drivers: 5,
    rideRequestInterval: 30000,
    cancelProbability: 0.2,
    driverOnlineProbability: 0.3,
    peakHours: false,
  },

  surge_pricing: {
    name: "Surge Pricing Event",
    description: "Concert/event ending with extreme demand",
    duration: 420000, // 7 minutes
    riders: 100,
    drivers: 25,
    rideRequestInterval: 2000,
    cancelProbability: 0.25,
    driverOnlineProbability: 0.8,
    peakHours: true,
    extremeDemand: true,
  },

  full_day: {
    name: "Full Day Simulation",
    description: "24-hour compressed into 15 minutes",
    duration: 900000, // 15 minutes
    riders: 150,
    drivers: 50,
    rideRequestInterval: 6000,
    cancelProbability: 0.1,
    driverOnlineProbability: 0.7,
    peakHours: false,
    variableDemand: true,
  },
};

class ScenarioRunner {
  constructor() {
    this.riderEngine = null;
    this.driverEngine = null;
    this.adminDashboard = null;
    this.isRunning = false;
    this.results = {
      scenario: null,
      startTime: null,
      endTime: null,
      totalRidesRequested: 0,
      totalRidesCompleted: 0,
      totalRidesCancelled: 0,
      totalEarnings: 0,
      averageWaitTime: 0,
      systemHealth: "GOOD",
    };
  }

  async runScenario(scenarioName, customOptions = {}) {
    const scenario = SCENARIOS[scenarioName];
    if (!scenario) {
      console.error(`Unknown scenario: ${scenarioName}`);
      console.log("Available scenarios:", Object.keys(SCENARIOS).join(", "));
      return;
    }

    const options = { ...scenario, ...customOptions };

    console.log("\n" + "═".repeat(70));
    console.log(`🎬 RUNNING SCENARIO: ${options.name}`);
    console.log("═".repeat(70));
    console.log(`Description: ${options.description}`);
    console.log(`Duration: ${options.duration / 1000}s`);
    console.log(`Riders: ${options.riders} | Drivers: ${options.drivers}`);
    console.log("═".repeat(70) + "\n");

    this.results.scenario = options.name;
    this.results.startTime = new Date().toISOString();
    this.isRunning = true;

    try {
      // Initialize engines
      this.riderEngine = new RiderSimulationEngine();
      this.driverEngine = new DriverSimulationEngine();
      this.adminDashboard = new AdminDashboard();

      // Create participants
      console.log("👥 Creating participants...\n");

      await Promise.all([
        this.riderEngine.createRiders(options.riders),
        this.driverEngine.createDrivers(options.drivers),
        this.adminDashboard.authenticate(),
      ]);

      console.log("\n🚀 Starting simulation...\n");

      // Start all components in parallel
      const startTime = Date.now();

      const simulationPromise = Promise.all([
        // Riders
        this.riderEngine.startSimulation({
          duration: options.duration,
          requestInterval: options.rideRequestInterval,
          cancelProbability: options.cancelProbability,
        }),

        // Drivers
        this.driverEngine.startSimulation({
          duration: options.duration,
          goOnlineProbability: options.driverOnlineProbability,
        }),

        // Admin
        this.adminDashboard.startMonitoring(),

        // Variable demand simulation (if enabled)
        options.variableDemand
          ? this.simulateVariableDemand(options.duration)
          : Promise.resolve(),
      ]);

      // Wait for simulation to complete
      await simulationPromise;

      // Collect results
      await this.collectResults();

      // Print final report
      this.printFinalReport();
    } catch (error) {
      console.error("Scenario error:", error);
    } finally {
      await this.cleanup();
      this.isRunning = false;
    }
  }

  async simulateVariableDemand(duration) {
    // Simulate changing demand throughout the day
    const phases = [
      { name: "Morning Rush", multiplier: 1.5, duration: duration * 0.2 },
      { name: "Midday", multiplier: 0.6, duration: duration * 0.3 },
      { name: "Evening Rush", multiplier: 1.8, duration: duration * 0.2 },
      { name: "Night", multiplier: 0.3, duration: duration * 0.3 },
    ];

    let elapsed = 0;
    for (const phase of phases) {
      if (!this.isRunning) break;

      console.log(
        `\n[Variable Demand] Entering phase: ${phase.name} (x${phase.multiplier})`,
      );

      await this.delay(phase.duration);
      elapsed += phase.duration;
    }
  }

  async collectResults() {
    // Aggregate rider stats
    const riderStats = this.riderEngine.riders.map((r) => r.getStats());
    this.results.totalRidesRequested = riderStats.reduce(
      (sum, s) => sum + s.ridesRequested,
      0,
    );
    this.results.totalRidesCompleted = riderStats.reduce(
      (sum, s) => sum + s.ridesCompleted,
      0,
    );
    this.results.totalRidesCancelled = riderStats.reduce(
      (sum, s) => sum + s.ridesCancelled,
      0,
    );

    // Aggregate driver stats
    const driverStats = this.driverEngine.drivers.map((d) => d.getStats());
    this.results.totalEarnings = driverStats.reduce(
      (sum, s) => sum + s.earnings,
      0,
    );

    // Calculate average wait time (if we tracked it)
    const completedRides = riderStats.filter((s) => s.ridesCompleted > 0);
    if (completedRides.length > 0) {
      const totalWaitTime = completedRides.reduce((sum, s) => {
        return sum + (s.waitTimes?.reduce((a, b) => a + b, 0) || 0);
      }, 0);
      const totalCompleted = completedRides.reduce(
        (sum, s) => sum + s.ridesCompleted,
        0,
      );
      this.results.averageWaitTime =
        totalCompleted > 0 ? totalWaitTime / totalCompleted : 0;
    }

    this.results.endTime = new Date().toISOString();
  }

  printFinalReport() {
    console.log("\n" + "═".repeat(70));
    console.log("📊 SIMULATION RESULTS");
    console.log("═".repeat(70));
    console.log(`Scenario:      ${this.results.scenario}`);
    console.log(
      `Duration:      ${((new Date(this.results.endTime) - new Date(this.results.startTime)) / 1000).toFixed(0)}s`,
    );
    console.log();
    console.log("RIDE STATISTICS:");
    console.log(`  Total Requested:  ${this.results.totalRidesRequested}`);
    console.log(`  Total Completed:  ${this.results.totalRidesCompleted}`);
    console.log(`  Total Cancelled:  ${this.results.totalRidesCancelled}`);
    console.log(`  Completion Rate:  ${this.getCompletionRate()}%`);
    console.log();
    console.log("DRIVER STATISTICS:");
    console.log(
      `  Total Drivers:    ${this.driverEngine?.drivers?.length || 0}`,
    );
    console.log(
      `  Total Earnings:   $${this.results.totalEarnings.toFixed(2)}`,
    );
    console.log(
      `  Avg per Driver:   $${(this.results.totalEarnings / (this.driverEngine?.drivers?.length || 1)).toFixed(2)}`,
    );
    console.log();
    console.log("SYSTEM METRICS:");
    console.log(
      `  Average Wait:     ${this.results.averageWaitTime.toFixed(1)}s`,
    );
    console.log(`  System Health:    ${this.results.systemHealth}`);
    console.log("═".repeat(70) + "\n");
  }

  getCompletionRate() {
    const total =
      this.results.totalRidesCompleted + this.results.totalRidesCancelled;
    return total > 0
      ? ((this.results.totalRidesCompleted / total) * 100).toFixed(1)
      : 0;
  }

  async cleanup() {
    console.log("\n🧹 Cleaning up...");

    if (this.riderEngine) await this.riderEngine.close();
    if (this.driverEngine) await this.driverEngine.close();
    if (this.adminDashboard) this.adminDashboard.stop();

    console.log("✅ Cleanup complete");
  }

  delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  listScenarios() {
    console.log("\n📋 Available Scenarios:\n");

    Object.entries(SCENARIOS).forEach(([key, scenario]) => {
      console.log(`  ${key.padEnd(20)} - ${scenario.name}`);
      console.log(`  ${"".padEnd(20)}   ${scenario.description}`);
      console.log(
        `  ${"".padEnd(20)}   Riders: ${scenario.riders} | Drivers: ${scenario.drivers} | Duration: ${scenario.duration / 1000}s`,
      );
      console.log();
    });
  }
}

// CLI Interface
async function main() {
  const runner = new ScenarioRunner();
  const args = process.argv.slice(2);
  const command = args[0];

  console.log(
    "╔════════════════════════════════════════════════════════════════╗",
  );
  console.log(
    "║           InDrive02 Realistic Scenario Runner                 ║",
  );
  console.log(
    "╚════════════════════════════════════════════════════════════════╝\n",
  );

  if (!command || command === "list") {
    runner.listScenarios();
    console.log("Usage: node realistic-scenarios.js <scenario_name>");
    console.log("Example: node realistic-scenarios.js morning_rush");
    process.exit(0);
  }

  if (command === "quick") {
    // Run a quick test scenario
    await runner.runScenario("lunch_time", { duration: 60000 });
  } else if (SCENARIOS[command]) {
    await runner.runScenario(command);
  } else {
    console.error(`Unknown scenario: ${command}`);
    runner.listScenarios();
    process.exit(1);
  }

  process.exit(0);
}

// Handle graceful shutdown
process.on("SIGINT", async () => {
  console.log("\n\n🛑 Stopping scenario...");
  process.exit(0);
});

if (require.main === module) {
  main();
}

module.exports = { ScenarioRunner, SCENARIOS };
