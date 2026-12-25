#!/usr/bin/env node

/**
 * Realistic Rider Simulator for InDrive02
 * Simulates multiple riders booking rides in a realistic city environment
 */

const axios = require("axios");
const WebSocket = require("ws");

const API_GATEWAY = process.env.API_GATEWAY || "http://localhost:3000";
const WS_ENDPOINT = process.env.WS_ENDPOINT || "ws://localhost:3007";

// NYC coordinates for realistic simulation
const NYC_BOUNDS = {
  minLat: 40.4774,
  maxLat: 40.9176,
  minLng: -74.2591,
  maxLng: -73.7004,
};

// Popular NYC locations
const POPULAR_LOCATIONS = [
  { name: "Times Square", lat: 40.758, lng: -73.9855 },
  { name: "Central Park", lat: 40.7829, lng: -73.9654 },
  { name: "Brooklyn Bridge", lat: 40.7061, lng: -73.9969 },
  { name: "Empire State", lat: 40.7484, lng: -73.9857 },
  { name: "Wall Street", lat: 40.7074, lng: -74.0113 },
  { name: "Williamsburg", lat: 40.7081, lng: -73.9571 },
  { name: "JFK Airport", lat: 40.6413, lng: -73.7781 },
  { name: "Grand Central", lat: 40.7527, lng: -73.9772 },
  { name: "Chelsea Market", lat: 40.7424, lng: -74.0061 },
  { name: "SoHo", lat: 40.7233, lng: -74.003 },
];

class RiderSimulator {
  constructor(riderId, phone) {
    this.riderId = riderId;
    this.phone = phone;
    this.token = null;
    this.ws = null;
    this.currentRide = null;
    this.stats = {
      ridesRequested: 0,
      ridesCompleted: 0,
      ridesCancelled: 0,
      totalSpent: 0,
      waitTimes: [],
    };
  }

  async authenticate() {
    try {
      // Step 1: Request OTP
      console.log(`[Rider ${this.riderId}] Requesting OTP...`);
      await axios.post(`${API_GATEWAY}/auth/login`, {
        phone: this.phone,
        role: "rider",
      });

      // Step 2: Verify OTP (using mock OTP 123456)
      const verifyResponse = await axios.post(`${API_GATEWAY}/auth/verify`, {
        phone: this.phone,
        otp: "123456",
        deviceId: `simulator-device-${this.riderId}`,
      });

      this.token = verifyResponse.data.token;
      console.log(`[Rider ${this.riderId}] ✅ Authenticated`);

      // Step 3: Connect WebSocket
      await this.connectWebSocket();

      return true;
    } catch (error) {
      console.error(
        `[Rider ${this.riderId}] ❌ Authentication failed:`,
        error.message,
      );
      return false;
    }
  }

  async connectWebSocket() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(`${WS_ENDPOINT}?token=${this.token}`);

      this.ws.on("open", () => {
        console.log(`[Rider ${this.riderId}] ✅ WebSocket connected`);
        resolve();
      });

      this.ws.on("message", (data) => {
        const message = JSON.parse(data);
        this.handleWebSocketMessage(message);
      });

      this.ws.on("error", (error) => {
        console.error(
          `[Rider ${this.riderId}] WebSocket error:`,
          error.message,
        );
        reject(error);
      });

      this.ws.on("close", () => {
        console.log(`[Rider ${this.riderId}] WebSocket disconnected`);
      });
    });
  }

  handleWebSocketMessage(message) {
    switch (message.type) {
      case "connected":
        console.log(`[Rider ${this.riderId}] WebSocket confirmed connection`);
        break;

      case "ride_matched":
        console.log(
          `[Rider ${this.riderId}] 🚗 Driver matched! ETA: ${message.eta} minutes`,
        );
        this.currentRide.matchedAt = Date.now();
        break;

      case "driver_location":
        if (this.currentRide) {
          console.log(`[Rider ${this.riderId}] 📍 Driver location updated`);
        }
        break;

      case "ride_status_changed":
        console.log(`[Rider ${this.riderId}] Ride status: ${message.status}`);
        if (message.status === "DRIVER_ARRIVED") {
          console.log(`[Rider ${this.riderId}] 🎯 Driver has arrived!`);
        } else if (message.status === "RIDE_STARTED") {
          console.log(`[Rider ${this.riderId}] 🚀 Ride started!`);
        } else if (message.status === "RIDE_COMPLETED") {
          console.log(`[Rider ${this.riderId}] ✅ Ride completed!`);
          this.stats.ridesCompleted++;
          this.currentRide = null;
        }
        break;

      case "notification":
        console.log(
          `[Rider ${this.riderId}] Notification: ${message.notification.title}`,
        );
        break;

      case "error":
        console.error(`[Rider ${this.riderId}] Error:`, message.message);
        break;
    }
  }

  async requestRide() {
    if (this.currentRide) {
      console.log(`[Rider ${this.riderId}] Already has an active ride`);
      return;
    }

    // Pick random pickup and destination
    const pickup = this.getRandomLocation();
    let destination = this.getRandomLocation();
    while (destination.name === pickup.name) {
      destination = this.getRandomLocation();
    }

    console.log(
      `[Rider ${this.riderId}] 📝 Requesting ride from ${pickup.name} to ${destination.name}`,
    );

    try {
      const response = await axios.post(
        `${API_GATEWAY}/rides`,
        {
          pickup: {
            latitude: pickup.lat,
            longitude: pickup.lng,
            address: pickup.name,
          },
          destination: {
            latitude: destination.lat,
            longitude: destination.lng,
            address: destination.name,
          },
          rideType: this.getRandomRideType(),
        },
        { headers: { Authorization: `Bearer ${this.token}` } },
      );

      this.currentRide = {
        rideId: response.data.rideId,
        pickup,
        destination,
        status: response.data.status,
        price: response.data.estimatedPrice,
        requestedAt: Date.now(),
      };

      this.stats.ridesRequested++;
      console.log(
        `[Rider ${this.riderId}] ✅ Ride requested: ${response.data.rideId} ($${response.data.estimatedPrice})`,
      );

      // Join ride room for real-time updates
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(
          JSON.stringify({
            type: "join_ride_room",
            payload: { rideId: response.data.rideId },
          }),
        );
      }

      return response.data.rideId;
    } catch (error) {
      console.error(
        `[Rider ${this.riderId}] ❌ Failed to request ride:`,
        error.message,
      );
      return null;
    }
  }

  async cancelRide(reason = "Changed my mind") {
    if (!this.currentRide) {
      console.log(`[Rider ${this.riderId}] No active ride to cancel`);
      return;
    }

    try {
      await axios.post(
        `${API_GATEWAY}/rides/${this.currentRide.rideId}/cancel`,
        { reason },
        { headers: { Authorization: `Bearer ${this.token}` } },
      );

      console.log(
        `[Rider ${this.riderId}] ❌ Ride cancelled: ${this.currentRide.rideId}`,
      );
      this.stats.ridesCancelled++;
      this.currentRide = null;
    } catch (error) {
      console.error(
        `[Rider ${this.riderId}] Failed to cancel ride:`,
        error.message,
      );
    }
  }

  async getRideHistory() {
    try {
      const response = await axios.get(`${API_GATEWAY}/rides/history`, {
        headers: { Authorization: `Bearer ${this.token}` },
      });
      return response.data;
    } catch (error) {
      console.error(
        `[Rider ${this.riderId}] Failed to get ride history:`,
        error.message,
      );
      return [];
    }
  }

  async checkWallet() {
    try {
      const response = await axios.get(`${API_GATEWAY}/wallet/balance`, {
        headers: { Authorization: `Bearer ${this.token}` },
      });
      console.log(
        `[Rider ${this.riderId}] Wallet balance: $${response.data.balance}`,
      );
      return response.data.balance;
    } catch (error) {
      console.error(
        `[Rider ${this.riderId}] Failed to check wallet:`,
        error.message,
      );
      return 0;
    }
  }

  getRandomLocation() {
    return POPULAR_LOCATIONS[
      Math.floor(Math.random() * POPULAR_LOCATIONS.length)
    ];
  }

  getRandomRideType() {
    const types = ["ECONOMY", "COMFORT", "PREMIUM"];
    const weights = [0.7, 0.25, 0.05]; // 70% economy, 25% comfort, 5% premium
    const random = Math.random();
    let sum = 0;
    for (let i = 0; i < types.length; i++) {
      sum += weights[i];
      if (random <= sum) return types[i];
    }
    return types[0];
  }

  getStats() {
    return {
      riderId: this.riderId,
      ...this.stats,
      hasActiveRide: !!this.currentRide,
    };
  }

  async close() {
    if (this.ws) {
      this.ws.close();
    }
  }
}

// Simulation scenarios
class RiderSimulationEngine {
  constructor() {
    this.riders = [];
    this.isRunning = false;
  }

  async createRiders(count) {
    console.log(`Creating ${count} simulated riders...`);

    for (let i = 0; i < count; i++) {
      const riderId = `rider_${Date.now()}_${i}`;
      const phone = `+1555${String(1000000 + i).slice(1)}`;

      const rider = new RiderSimulator(riderId, phone);
      const success = await rider.authenticate();

      if (success) {
        this.riders.push(rider);
        console.log(`✅ Created rider ${i + 1}/${count}`);
      } else {
        console.log(`❌ Failed to create rider ${i + 1}/${count}`);
      }

      // Small delay between riders to avoid overwhelming the system
      await this.delay(500);
    }

    console.log(`\n✅ Successfully created ${this.riders.length} riders\n`);
  }

  async startSimulation(options = {}) {
    const {
      duration = 300000, // 5 minutes default
      requestInterval = 10000, // 10 seconds between ride requests
      cancelProbability = 0.1, // 10% chance to cancel
    } = options;

    console.log("🚀 Starting rider simulation...");
    console.log(`Duration: ${duration / 1000}s`);
    console.log(`Request interval: ${requestInterval / 1000}s`);
    console.log(`Cancel probability: ${cancelProbability * 100}%\n`);

    this.isRunning = true;
    const startTime = Date.now();

    // Randomly request rides
    const interval = setInterval(async () => {
      if (!this.isRunning || Date.now() - startTime > duration) {
        clearInterval(interval);
        return;
      }

      // Pick a random rider without an active ride
      const availableRiders = this.riders.filter((r) => !r.currentRide);
      if (availableRiders.length === 0) return;

      const rider =
        availableRiders[Math.floor(Math.random() * availableRiders.length)];

      // Request a ride
      await rider.requestRide();

      // Randomly cancel some rides (simulating real behavior)
      if (Math.random() < cancelProbability && rider.currentRide) {
        await this.delay(5000); // Wait 5 seconds before cancelling
        if (rider.currentRide) {
          await rider.cancelRide("Found another ride");
        }
      }
    }, requestInterval);

    // Print stats every 30 seconds
    const statsInterval = setInterval(() => {
      if (!this.isRunning || Date.now() - startTime > duration) {
        clearInterval(statsInterval);
        return;
      }
      this.printStats();
    }, 30000);

    // Stop after duration
    setTimeout(() => {
      this.stopSimulation();
    }, duration);
  }

  stopSimulation() {
    console.log("\n🛑 Stopping simulation...");
    this.isRunning = false;
    this.printStats();
  }

  printStats() {
    console.log("\n📊 Rider Simulation Statistics:");
    console.log("─".repeat(50));

    const totalRidesRequested = this.riders.reduce(
      (sum, r) => sum + r.stats.ridesRequested,
      0,
    );
    const totalRidesCompleted = this.riders.reduce(
      (sum, r) => sum + r.stats.ridesCompleted,
      0,
    );
    const totalRidesCancelled = this.riders.reduce(
      (sum, r) => sum + r.stats.ridesCancelled,
      0,
    );
    const activeRides = this.riders.filter((r) => r.currentRide).length;

    console.log(`Total Riders:        ${this.riders.length}`);
    console.log(`Rides Requested:     ${totalRidesRequested}`);
    console.log(`Rides Completed:     ${totalRidesCompleted}`);
    console.log(`Rides Cancelled:     ${totalRidesCancelled}`);
    console.log(`Active Rides:        ${activeRides}`);
    console.log(
      `Completion Rate:     ${totalRidesRequested > 0 ? ((totalRidesCompleted / totalRidesRequested) * 100).toFixed(1) : 0}%`,
    );
    console.log("─".repeat(50));
  }

  async close() {
    console.log("Closing all rider connections...");
    for (const rider of this.riders) {
      await rider.close();
    }
  }

  delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

// CLI Interface
async function main() {
  const args = process.argv.slice(2);
  const riderCount = parseInt(args[0]) || 5;
  const duration = parseInt(args[1]) || 300000; // 5 minutes

  console.log("╔════════════════════════════════════════╗");
  console.log("║   InDrive02 Rider Simulator           ║");
  console.log("╚════════════════════════════════════════╝\n");

  const engine = new RiderSimulationEngine();

  try {
    // Create riders
    await engine.createRiders(riderCount);

    // Start simulation
    await engine.startSimulation({
      duration,
      requestInterval: 8000,
      cancelProbability: 0.15,
    });

    // Wait for simulation to complete
    await engine.delay(duration + 5000);
  } catch (error) {
    console.error("Simulation error:", error);
  } finally {
    await engine.close();
    console.log("\n✅ Simulation complete!");
    process.exit(0);
  }
}

if (require.main === module) {
  main();
}

module.exports = { RiderSimulator, RiderSimulationEngine };
