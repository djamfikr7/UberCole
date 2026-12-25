#!/usr/bin/env node

/**
 * Realistic Driver Simulator for InDrive02
 * Simulates drivers accepting rides and moving through the city
 */

const axios = require("axios");
const WebSocket = require("ws");

const API_GATEWAY = process.env.API_GATEWAY || "http://localhost:3000";
const WS_ENDPOINT = process.env.WS_ENDPOINT || "ws://localhost:3007";

// NYC areas with high driver concentration
const DRIVER_AREAS = [
  { name: "Manhattan CBD", lat: 40.758, lng: -73.9855, radius: 2 },
  { name: "Brooklyn Heights", lat: 40.696, lng: -73.9969, radius: 1.5 },
  { name: "Queens Plaza", lat: 40.7484, lng: -73.9376, radius: 2 },
  { name: "Williamsburg", lat: 40.7081, lng: -73.9571, radius: 1.5 },
  { name: "JFK Area", lat: 40.6413, lng: -73.7781, radius: 3 },
];

class DriverSimulator {
  constructor(driverId, phone, vehicleInfo) {
    this.driverId = driverId;
    this.phone = phone;
    this.vehicleInfo = vehicleInfo;
    this.token = null;
    this.ws = null;
    this.currentLocation = null;
    this.isOnline = false;
    this.currentRide = null;
    this.stats = {
      ridesAccepted: 0,
      ridesCompleted: 0,
      ridesDeclined: 0,
      earnings: 0,
      onlineTime: 0,
      totalDistance: 0,
    };
    this.onlineSince = null;
    this.movementInterval = null;
  }

  async authenticate() {
    try {
      console.log(`[Driver ${this.driverId}] Requesting OTP...`);
      await axios.post(`${API_GATEWAY}/auth/login`, {
        phone: this.phone,
        role: "driver",
      });

      const verifyResponse = await axios.post(`${API_GATEWAY}/auth/verify`, {
        phone: this.phone,
        otp: "123456",
        deviceId: `driver-device-${this.driverId}`,
      });

      this.token = verifyResponse.data.token;
      console.log(`[Driver ${this.driverId}] ✅ Authenticated`);

      await this.connectWebSocket();
      return true;
    } catch (error) {
      console.error(
        `[Driver ${this.driverId}] ❌ Authentication failed:`,
        error.message,
      );
      return false;
    }
  }

  async connectWebSocket() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(`${WS_ENDPOINT}?token=${this.token}`);

      this.ws.on("open", () => {
        console.log(`[Driver ${this.driverId}] ✅ WebSocket connected`);
        resolve();
      });

      this.ws.on("message", (data) => {
        const message = JSON.parse(data);
        this.handleWebSocketMessage(message);
      });

      this.ws.on("error", (error) => {
        console.error(
          `[Driver ${this.driverId}] WebSocket error:`,
          error.message,
        );
      });

      this.ws.on("close", () => {
        console.log(`[Driver ${this.driverId}] WebSocket disconnected`);
      });
    });
  }

  handleWebSocketMessage(message) {
    switch (message.type) {
      case "connected":
        console.log(`[Driver ${this.driverId}] WebSocket confirmed connection`);
        break;

      case "driver_ride_offered":
        console.log(`[Driver ${this.driverId}] 🔔 Ride offer received!`);
        this.handleRideOffer(message);
        break;

      case "notification":
        console.log(
          `[Driver ${this.driverId}] Notification: ${message.notification?.title}`,
        );
        break;

      case "error":
        console.error(`[Driver ${this.driverId}] Error:`, message.message);
        break;
    }
  }

  async handleRideOffer(offer) {
    const { rideId, eta, expiresAt } = offer;

    // Simulate driver decision making
    // Higher-rated drivers are more selective
    const acceptProbability =
      this.vehicleInfo.rating >= 4.8
        ? 0.9
        : this.vehicleInfo.rating >= 4.5
          ? 0.8
          : 0.7;

    if (Math.random() < acceptProbability) {
      console.log(`[Driver ${this.driverId}] ✅ Accepting ride ${rideId}`);
      await this.acceptRide(rideId);
    } else {
      console.log(`[Driver ${this.driverId}] ❌ Declining ride ${rideId}`);
      this.stats.ridesDeclined++;
    }
  }

  async goOnline() {
    // Start in a random area
    const area = DRIVER_AREAS[Math.floor(Math.random() * DRIVER_AREAS.length)];
    this.currentLocation = this.getRandomLocationInArea(area);

    this.isOnline = true;
    this.onlineSince = Date.now();

    console.log(`[Driver ${this.driverId}] 🟢 Going online at ${area.name}`);

    // Update location and availability
    await this.updateLocation(
      this.currentLocation.lat,
      this.currentLocation.lng,
      true,
    );

    // Start moving around
    this.startMovement();

    return true;
  }

  async goOffline() {
    if (this.currentRide) {
      console.log(
        `[Driver ${this.driverId}] Cannot go offline - has active ride`,
      );
      return false;
    }

    this.isOnline = false;

    if (this.onlineSince) {
      const onlineDuration = Date.now() - this.onlineSince;
      this.stats.onlineTime += onlineDuration;
    }

    // Stop movement
    if (this.movementInterval) {
      clearInterval(this.movementInterval);
      this.movementInterval = null;
    }

    // Update availability
    await this.updateLocation(
      this.currentLocation.lat,
      this.currentLocation.lng,
      false,
    );

    console.log(`[Driver ${this.driverId}] 🔴 Going offline`);
    return true;
  }

  startMovement() {
    // Move around every 10-30 seconds
    this.movementInterval = setInterval(
      async () => {
        if (!this.isOnline || this.currentRide) return;

        // Move to a nearby location
        const newLocation = this.getNearbyLocation(this.currentLocation, 0.5); // 0.5km max movement
        this.currentLocation = newLocation;

        await this.updateLocation(newLocation.lat, newLocation.lng, true);

        // Calculate distance moved
        const distance = this.calculateDistance(
          this.currentLocation,
          newLocation,
        );
        this.stats.totalDistance += distance;
      },
      10000 + Math.random() * 20000,
    ); // 10-30 seconds
  }

  async updateLocation(lat, lng, isAvailable) {
    try {
      await axios.post(
        `${API_GATEWAY}/geo/drivers/location`,
        {
          latitude: lat,
          longitude: lng,
          isAvailable: isAvailable && !this.currentRide,
        },
        { headers: { Authorization: `Bearer ${this.token}` } },
      );
    } catch (error) {
      console.error(
        `[Driver ${this.driverId}] Failed to update location:`,
        error.message,
      );
    }
  }

  async acceptRide(rideId) {
    try {
      const response = await axios.post(
        `${API_GATEWAY}/rides/${rideId}/accept`,
        {},
        { headers: { Authorization: `Bearer ${this.token}` } },
      );

      this.currentRide = {
        rideId: rideId,
        status: "MATCHED",
        acceptedAt: Date.now(),
      };

      this.stats.ridesAccepted++;
      console.log(`[Driver ${this.driverId}] ✅ Ride accepted: ${rideId}`);

      // Simulate the ride flow
      await this.simulateRideFlow(rideId);
    } catch (error) {
      console.error(
        `[Driver ${this.driverId}] Failed to accept ride:`,
        error.message,
      );
      this.currentRide = null;
    }
  }

  async simulateRideFlow(rideId) {
    // Simulate driver arriving at pickup (30-60 seconds)
    await this.delay(30000 + Math.random() * 30000);

    if (!this.currentRide) return;

    console.log(`[Driver ${this.driverId}] 🎯 Arrived at pickup location`);
    await this.updateRideStatus(rideId, "DRIVER_ARRIVED");

    // Wait for rider (10-20 seconds)
    await this.delay(10000 + Math.random() * 10000);

    if (!this.currentRide) return;

    console.log(`[Driver ${this.driverId}] 🚀 Starting ride`);
    await this.updateRideStatus(rideId, "RIDE_STARTED");

    // Simulate trip duration (60-180 seconds based on distance)
    const tripDuration = 60000 + Math.random() * 120000;

    // Simulate movement during trip
    const movementSteps = 5;
    const stepDuration = tripDuration / movementSteps;

    for (let i = 0; i < movementSteps; i++) {
      await this.delay(stepDuration);
      if (!this.currentRide) return;

      // Move towards destination
      this.currentLocation = this.getNearbyLocation(this.currentLocation, 1.0);
      await this.updateLocation(
        this.currentLocation.lat,
        this.currentLocation.lng,
        false,
      );
    }

    if (!this.currentRide) return;

    console.log(`[Driver ${this.driverId}] ✅ Completing ride`);
    await this.completeRide(rideId);
  }

  async updateRideStatus(rideId, status) {
    try {
      await axios.post(
        `${API_GATEWAY}/rides/${rideId}/status`,
        { status },
        { headers: { Authorization: `Bearer ${this.token}` } },
      );
    } catch (error) {
      console.error(
        `[Driver ${this.driverId}] Failed to update status:`,
        error.message,
      );
    }
  }

  async completeRide(rideId) {
    try {
      // Calculate random trip metrics
      const distance = 2 + Math.random() * 8; // 2-10 km
      const duration = 10 + Math.random() * 30; // 10-40 minutes

      await axios.post(
        `${API_GATEWAY}/rides/${rideId}/complete`,
        {
          actualDistanceKm: distance,
          actualDurationMin: duration,
        },
        { headers: { Authorization: `Bearer ${this.token}` } },
      );

      // Estimate earnings (70% of fare after 25% platform fee)
      const fare = 5 + distance * 1.5 + duration * 0.25;
      const earnings = fare * 0.75;

      this.stats.ridesCompleted++;
      this.stats.earnings += earnings;
      this.currentRide = null;

      console.log(
        `[Driver ${this.driverId}] ✅ Ride completed! Earnings: $${earnings.toFixed(2)}`,
      );
    } catch (error) {
      console.error(
        `[Driver ${this.driverId}] Failed to complete ride:`,
        error.message,
      );
    }
  }

  getRandomLocationInArea(area) {
    const r = area.radius * Math.sqrt(Math.random());
    const theta = Math.random() * 2 * Math.PI;

    // Convert km to degrees (approximate)
    const latOffset = (r * Math.cos(theta)) / 111;
    const lngOffset =
      (r * Math.sin(theta)) / (111 * Math.cos((area.lat * Math.PI) / 180));

    return {
      lat: area.lat + latOffset,
      lng: area.lng + lngOffset,
    };
  }

  getNearbyLocation(location, maxDistanceKm) {
    const r = maxDistanceKm * Math.sqrt(Math.random());
    const theta = Math.random() * 2 * Math.PI;

    const latOffset = (r * Math.cos(theta)) / 111;
    const lngOffset =
      (r * Math.sin(theta)) / (111 * Math.cos((location.lat * Math.PI) / 180));

    return {
      lat: location.lat + latOffset,
      lng: location.lng + lngOffset,
    };
  }

  calculateDistance(loc1, loc2) {
    const R = 6371; // Earth's radius in km
    const dLat = ((loc2.lat - loc1.lat) * Math.PI) / 180;
    const dLng = ((loc2.lng - loc1.lng) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((loc1.lat * Math.PI) / 180) *
        Math.cos((loc2.lat * Math.PI) / 180) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  getStats() {
    const onlineHours = this.stats.onlineTime / (1000 * 60 * 60);
    return {
      driverId: this.driverId,
      isOnline: this.isOnline,
      hasActiveRide: !!this.currentRide,
      ...this.stats,
      onlineHours: onlineHours.toFixed(2),
      hourlyEarnings:
        onlineHours > 0 ? (this.stats.earnings / onlineHours).toFixed(2) : 0,
      acceptanceRate:
        this.stats.ridesAccepted + this.stats.ridesDeclined > 0
          ? (
              (this.stats.ridesAccepted /
                (this.stats.ridesAccepted + this.stats.ridesDeclined)) *
              100
            ).toFixed(1)
          : 0,
    };
  }

  delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async close() {
    if (this.isOnline) {
      await this.goOffline();
    }
    if (this.ws) {
      this.ws.close();
    }
  }
}

// Driver Simulation Engine
class DriverSimulationEngine {
  constructor() {
    this.drivers = [];
    this.isRunning = false;
  }

  async createDrivers(count) {
    console.log(`Creating ${count} simulated drivers...`);

    const vehicleTypes = ["ECONOMY", "COMFORT", "PREMIUM"];
    const vehicleModels = {
      ECONOMY: ["Toyota Camry", "Honda Accord", "Nissan Altima"],
      COMFORT: ["BMW 3 Series", "Mercedes C-Class", "Audi A4"],
      PREMIUM: ["Mercedes S-Class", "BMW 7 Series", "Tesla Model S"],
    };

    for (let i = 0; i < count; i++) {
      const driverId = `driver_${Date.now()}_${i}`;
      const phone = `+1666${String(1000000 + i).slice(1)}`;
      const vehicleType =
        vehicleTypes[Math.floor(Math.random() * vehicleTypes.length)];
      const rating = 4.0 + Math.random() * 1.0; // 4.0-5.0 rating

      const vehicleInfo = {
        type: vehicleType,
        model:
          vehicleModels[vehicleType][
            Math.floor(Math.random() * vehicleModels[vehicleType].length)
          ],
        year: 2018 + Math.floor(Math.random() * 6),
        rating: parseFloat(rating.toFixed(1)),
        totalRides: Math.floor(Math.random() * 1000),
      };

      const driver = new DriverSimulator(driverId, phone, vehicleInfo);
      const success = await driver.authenticate();

      if (success) {
        this.drivers.push(driver);
        console.log(
          `✅ Created driver ${i + 1}/${count} (${vehicleType}, Rating: ${vehicleInfo.rating})`,
        );
      } else {
        console.log(`❌ Failed to create driver ${i + 1}/${count}`);
      }

      await this.delay(500);
    }

    console.log(`\n✅ Successfully created ${this.drivers.length} drivers\n`);
  }

  async startSimulation(options = {}) {
    const { duration = 300000, goOnlineProbability = 0.8 } = options;

    console.log("🚀 Starting driver simulation...");
    console.log(`Duration: ${duration / 1000}s`);
    console.log(`Online probability: ${goOnlineProbability * 100}%\n`);

    this.isRunning = true;

    // Randomly bring drivers online
    for (const driver of this.drivers) {
      if (Math.random() < goOnlineProbability) {
        await driver.goOnline();
        await this.delay(1000 + Math.random() * 2000);
      }
    }

    // Print stats every 30 seconds
    const statsInterval = setInterval(() => {
      if (!this.isRunning) {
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
    console.log("\n🛑 Stopping driver simulation...");
    this.isRunning = false;
    this.printStats();
  }

  printStats() {
    console.log("\n📊 Driver Simulation Statistics:");
    console.log("─".repeat(70));

    const onlineDrivers = this.drivers.filter((d) => d.isOnline).length;
    const busyDrivers = this.drivers.filter((d) => d.currentRide).length;
    const totalAccepted = this.drivers.reduce(
      (sum, d) => sum + d.stats.ridesAccepted,
      0,
    );
    const totalCompleted = this.drivers.reduce(
      (sum, d) => sum + d.stats.ridesCompleted,
      0,
    );
    const totalEarnings = this.drivers.reduce(
      (sum, d) => sum + d.stats.earnings,
      0,
    );

    console.log(`Total Drivers:       ${this.drivers.length}`);
    console.log(
      `Online:              ${onlineDrivers} (${((onlineDrivers / this.drivers.length) * 100).toFixed(0)}%)`,
    );
    console.log(`Busy with Rides:     ${busyDrivers}`);
    console.log(`Rides Accepted:      ${totalAccepted}`);
    console.log(`Rides Completed:     ${totalCompleted}`);
    console.log(`Total Earnings:      $${totalEarnings.toFixed(2)}`);
    console.log(
      `Avg per Driver:      $${(totalEarnings / this.drivers.length).toFixed(2)}`,
    );
    console.log("─".repeat(70));
  }

  async close() {
    console.log("Closing all driver connections...");
    for (const driver of this.drivers) {
      await driver.close();
    }
  }

  delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

// CLI Interface
async function main() {
  const args = process.argv.slice(2);
  const driverCount = parseInt(args[0]) || 10;
  const duration = parseInt(args[1]) || 300000;

  console.log("╔════════════════════════════════════════╗");
  console.log("║   InDrive02 Driver Simulator          ║");
  console.log("╚════════════════════════════════════════╝\n");

  const engine = new DriverSimulationEngine();

  try {
    await engine.createDrivers(driverCount);
    await engine.startSimulation({ duration });
    await engine.delay(duration + 5000);
  } catch (error) {
    console.error("Simulation error:", error);
  } finally {
    await engine.close();
    console.log("\n✅ Driver simulation complete!");
    process.exit(0);
  }
}

if (require.main === module) {
  main();
}

module.exports = { DriverSimulator, DriverSimulationEngine };
