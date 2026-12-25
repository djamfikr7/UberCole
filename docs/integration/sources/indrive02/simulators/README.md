# InDrive02 Realistic Simulation Suite

A comprehensive simulation framework for testing the InDrive02 ride-hailing platform with realistic scenarios, concurrent users, and real-world traffic patterns.

## 🎯 Overview

This simulation suite provides:

- **Rider Simulators** - Book rides, track drivers, complete payments
- **Driver Simulators** - Accept rides, navigate, complete trips
- **Admin Dashboard** - Monitor operations, view metrics, receive alerts
- **Realistic Scenarios** - Rush hour, weekend leisure, airport transfers, etc.
- **Test Data Generator** - Seed database with realistic user data

## 📁 Files

```
simulators/
├── rider-simulator.js       # Individual rider behavior simulation
├── driver-simulator.js      # Individual driver behavior simulation
├── admin-dashboard.js       # Admin monitoring and control
├── realistic-scenarios.js   # Predefined realistic scenarios
├── generate-data.js         # Database seeding with realistic data
└── README.md               # This file

run-simulation.sh           # Master launcher script
```

## 🚀 Quick Start

### 1. Prerequisites

Ensure all services are running:

```bash
./mvp-test.sh
```

### 2. Install Dependencies

```bash
cd simulators
npm install axios ws pg
```

### 3. Run Interactive Menu

```bash
./run-simulation.sh
```

This will show an interactive menu to choose from various simulation options.

## 🎮 Usage

### Interactive Mode

```bash
./run-simulation.sh
```

Choose from the menu:

1. Generate test data
2. Run Morning Rush scenario
3. Run Evening Rush scenario
4. Run Lunch Time scenario
5. Run Weekend Leisure scenario
6. Run Full Day simulation
7. Run Custom scenario
8. Run Admin Dashboard only
9. List all scenarios
10. Quick test (1 minute)

### Command Line Mode

#### Generate Test Data

```bash
# Generate default data (50 riders, 30 drivers, 100 rides)
./run-simulation.sh data

# Generate custom amounts
./run-simulation.sh data 100 50 200
```

#### Run Scenarios

```bash
# Morning rush hour
./run-simulation.sh scenario morning_rush

# Evening rush hour
./run-simulation.sh scenario evening_rush

# Full day simulation
./run-simulation.sh scenario full_day

# List all scenarios
./run-simulation.sh scenario list
```

#### Run Individual Simulators

```bash
# Simulate 5 riders
./run-simulation.sh rider 5

# Simulate 10 drivers
./run-simulation.sh driver 10

# Run admin dashboard
./run-simulation.sh admin

# Quick 1-minute test
./run-simulation.sh test
```

## 📊 Available Scenarios

### 1. Morning Rush (`morning_rush`)

- **Duration:** 10 minutes
- **Riders:** 50
- **Drivers:** 30
- **Description:** High demand from residential areas to business districts
- **Characteristics:** High demand, low cancellation, drivers eager to work

### 2. Lunch Time (`lunch_time`)

- **Duration:** 5 minutes
- **Riders:** 25
- **Drivers:** 20
- **Description:** Moderate demand, short trips around business districts
- **Characteristics:** Quick trips, moderate cancellation

### 3. Evening Rush (`evening_rush`)

- **Duration:** 10 minutes
- **Riders:** 60
- **Drivers:** 35
- **Description:** High demand from business to residential areas
- **Characteristics:** Peak demand, tired drivers, longer trips

### 4. Weekend Leisure (`weekend_leisure`)

- **Duration:** 8 minutes
- **Riders:** 30
- **Drivers:** 15
- **Description:** Scattered demand across entertainment areas
- **Characteristics:** Relaxed pace, higher cancellation, fewer drivers

### 5. Airport Transfer (`airport_transfer`)

- **Duration:** 5 minutes
- **Riders:** 15
- **Drivers:** 10
- **Description:** Long trips to/from airport with premium vehicles
- **Characteristics:** High-value rides, premium vehicles, dedicated drivers

### 6. Low Demand (`low_demand`)

- **Duration:** 5 minutes
- **Riders:** 8
- **Drivers:** 5
- **Description:** Late night with minimal activity
- **Characteristics:** Sparse activity, longer wait times

### 7. Surge Pricing (`surge_pricing`)

- **Duration:** 7 minutes
- **Riders:** 100
- **Drivers:** 25
- **Description:** Concert/event ending with extreme demand
- **Characteristics:** Extreme demand, high cancellation, frustrated riders

### 8. Full Day (`full_day`)

- **Duration:** 15 minutes
- **Riders:** 150
- **Drivers:** 50
- **Description:** 24-hour compressed into 15 minutes with variable demand
- **Characteristics:** Multiple phases (morning rush, midday, evening rush, night)

## 🔧 Simulator Features

### Rider Simulator

- ✅ JWT authentication with OTP
- ✅ WebSocket connection for real-time updates
- ✅ Realistic ride booking from popular NYC locations
- ✅ Ride type selection (Economy 70%, Comfort 25%, Premium 5%)
- ✅ Random cancellation behavior
- ✅ Ride history tracking
- ✅ Wallet balance checking

### Driver Simulator

- ✅ JWT authentication
- ✅ WebSocket connection for ride offers
- ✅ Realistic location updates (moving around city)
- ✅ Intelligent ride acceptance (based on rating)
- ✅ Complete ride flow simulation:
  - Accept ride
  - Arrive at pickup
  - Start ride
  - Navigate to destination
  - Complete ride
- ✅ Earnings tracking
- ✅ Statistics (acceptance rate, hourly earnings)

### Admin Dashboard

- ✅ Real-time metrics monitoring
- ✅ Event stream processing
- ✅ Alert system (info, warning, critical)
- ✅ Active rides tracking
- ✅ Driver status monitoring
- ✅ System health checks
- ✅ Manual intervention simulation

## 📈 Test Data Generation

The data generator creates realistic:

### Users

- **Riders:** 50 users with realistic names, ratings, ride history
- **Drivers:** 30 drivers with vehicle info, ratings, locations
- **Distribution:** Spread across NYC (Manhattan, Brooklyn, Queens, Bronx)

### Vehicles

- **Economy (70%):** Toyota Camry, Honda Accord, Nissan Altima
- **Comfort (25%):** BMW 3 Series, Mercedes C-Class, Audi A4
- **Premium (5%):** Mercedes S-Class, BMW 7 Series, Tesla Model S

### Historical Rides

- 100 completed/cancelled rides
- Realistic timestamps (last 30 days)
- Proper wallet transactions
- Trust scores generated

## 🗺️ NYC Simulation Areas

### Manhattan

- Times Square
- Central Park
- Wall Street
- Chelsea
- Greenwich Village
- Harlem
- Midtown
- SoHo

### Brooklyn

- Williamsburg
- Brooklyn Heights
- Park Slope
- DUMBO
- Coney Island

### Queens

- Astoria
- Long Island City
- Flushing
- Jamaica

### Bronx

- South Bronx
- Riverdale

## 📊 Metrics Tracked

### System Metrics

- Active rides
- Online drivers
- Pending requests
- Completion rate
- Average wait time
- System health

### Rider Metrics

- Rides requested
- Rides completed
- Rides cancelled
- Total spent
- Average wait time

### Driver Metrics

- Rides accepted
- Rides completed
- Rides declined
- Total earnings
- Online time
- Acceptance rate
- Hourly earnings

## 🎨 Console Output

The simulators provide rich console output with:

- ✅ Real-time statistics
- 📊 Dashboard with metrics
- 🔔 Alert notifications
- 📝 Event logging
- 📈 Progress indicators

## 🔍 Example Output

```
╔════════════════════════════════════════════════════════════════╗
║           InDrive02 Admin Dashboard - Live Metrics            ║
╚════════════════════════════════════════════════════════════════╝

System Health: GOOD

📊 Key Metrics
────────────────────────────────────────────────────────────────
Active Rides:        12
Online Drivers:      23
Pending Requests:    5
Completed Rides:     45
Cancelled Rides:     8
Completion Rate:     84.9%

🔔 Recent Alerts (Last 10)
────────────────────────────────────────────────────────────────
[12:05:23] INFO: New ride requested: ride_123456
[12:05:45] INFO: Driver matched for ride_123456
[12:06:12] WARNING: High cancellation rate detected
```

## 🐛 Debugging

### View Service Logs

```bash
# API Gateway
tail -f /tmp/api-gateway.log

# Ride Service
tail -f /tmp/ride-service.log

# WebSocket Service
tail -f /tmp/websocket-service.log
```

### Check Service Status

```bash
curl http://localhost:3000/health  # API Gateway
curl http://localhost:3002/health  # Ride Service
curl http://localhost:3007/health  # WebSocket
```

### Database Queries

```bash
# Check active rides
PGPASSWORD=postgres psql -h localhost -U postgres -d indrive -c "SELECT COUNT(*) FROM rides WHERE status NOT IN ('RIDE_COMPLETED', 'CANCELLED');"

# Check online drivers
PGPASSWORD=postgres psql -h localhost -U postgres -d indrive -c "SELECT COUNT(*) FROM driver_profiles WHERE is_online = true;"
```

## 📝 Tips

1. **Start Small:** Begin with `quick` test or `lunch_time` scenario
2. **Monitor Resources:** Watch CPU/memory usage during large simulations
3. **Check Logs:** Review service logs if simulations fail
4. **Database:** Clear old data periodically to keep queries fast
5. **Redis:** Monitor Redis memory usage with `redis-cli INFO memory`

## 🔧 Customization

### Create Custom Scenario

Edit `simulators/realistic-scenarios.js` and add to `SCENARIOS` object:

```javascript
my_custom_scenario: {
  name: "My Scenario",
  description: "Custom scenario description",
  duration: 300000,        // 5 minutes
  riders: 20,
  drivers: 15,
  rideRequestInterval: 8000,
  cancelProbability: 0.1,
  driverOnlineProbability: 0.8
}
```

### Adjust Simulation Parameters

All simulators accept command-line arguments:

- **Riders:** Number of concurrent riders
- **Duration:** Simulation length in seconds
- **Request Interval:** Time between ride requests
- **Cancel Probability:** Chance of cancellation (0-1)

## 🎓 Learning Resources

- See `rider-simulator.js` for WebSocket client implementation
- See `driver-simulator.js` for ride flow state machine
- See `realistic-scenarios.js` for scenario orchestration
- See `admin-dashboard.js` for event stream processing

## 🤝 Contributing

To add new simulation features:

1. Create new simulator file in `simulators/`
2. Export main class/function
3. Add to `run-simulation.sh` menu
4. Update this README

## 📄 License

This simulation suite is part of the InDrive02 project.

---

**Happy Simulating! 🚗💨**
