# Velocity Genetic Simulation Framework

A browser-controlled, genetically-evolved simulation framework for the Velocity motorbike delivery platform.

## Architecture

- **Genetic Algorithm**: Evolves delivery scenarios as chromosomes composed of genes (actions)
- **Playwright Browser Automation**: Executes scenarios across all four apps simultaneously
- **Fault Injection**: Injects network delays, GPS drift, payment failures, and more
- **Fitness Evaluation**: Scenarios are scored on bug discovery, state coverage, and timing anomalies

## Quick Start

```bash
cd tests/web/genetic-simulation
npm install
npx playwright install chromium
npm run evolve
```

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| CUSTOMER_URL | http://localhost:8082 | Customer web app |
| DRIVER_URL | http://localhost:8083 | Driver web app |
| MERCHANT_URL | http://localhost:8084 | Merchant web app |
| ADMIN_URL | http://localhost:5173 | Admin dashboard |
| BACKEND_URL | http://localhost:3000 | Backend API |
| POPULATION_SIZE | 50 | Chromosomes per generation |
| MAX_GENERATIONS | 20 | Maximum evolution generations |
| MUTATION_RATE | 0.15 | Per-gene mutation probability |

## Project Structure

```
src/
  types/          # TypeScript interfaces for genes, chromosomes, fitness
  genes/          # Gene pool definitions for all actors
  actors/         # Playwright page objects for each app
  genetic/        # GA engine: encoder, population, operators, fitness, evolution
  execution/      # Scenario runner, fault injection, result collector
  seed/           # Hand-written seed scenarios
  utils/          # Logger, state machine utilities
```

## Docker Compose Test Environment

```bash
docker compose -f docker-compose.test.yml up --build
```
