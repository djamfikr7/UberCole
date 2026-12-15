import { EvolutionLoop, type EvolutionConfig } from './genetic/evolution-loop.js';
import { ScenarioExecutor, type AppUrls } from './execution/scenario-executor.js';
import { getSeedScenarios } from './seed/seed-scenarios.js';
import { Logger } from './utils/logger.js';
import { WsBroadcaster } from './reporting/ws-broadcaster.js';
import type { Chromosome } from './types/index.js';

const logger = new Logger();

const appUrls: AppUrls = {
  customer: process.env.CUSTOMER_URL || 'http://localhost:8082',
  driver: process.env.DRIVER_URL || 'http://localhost:8083',
  merchant: process.env.MERCHANT_URL || 'http://localhost:8084',
  admin: process.env.ADMIN_URL || 'http://localhost:5173',
  backend: process.env.BACKEND_URL || 'http://localhost:3000',
};

const config: EvolutionConfig = {
  population: {
    size: parseInt(process.env.POPULATION_SIZE || '50', 10),
    minGenes: 5,
    maxGenes: 25,
    elitismRatio: 0.1,
    seedChromosomes: getSeedScenarios(),
  },
  operators: {
    mutationRate: parseFloat(process.env.MUTATION_RATE || '0.15'),
    crossoverRate: parseFloat(process.env.CROSSOVER_RATE || '0.8'),
    tournamentSize: parseInt(process.env.TOURNAMENT_SIZE || '3', 10),
  },
  maxGenerations: parseInt(process.env.MAX_GENERATIONS || '20', 10),
  fitnessStagnationThreshold: parseInt(process.env.STAGNATION_THRESHOLD || '100', 10),
  adaptiveMutation: true,
  enableDeduplication: true,
  enableSmartSeeding: true,
};

async function main(): Promise<void> {
  logger.info('Starting Velocity Genetic Simulation Framework', {
    appUrls,
    populationSize: config.population.size,
    maxGenerations: config.maxGenerations,
  });

  const broadcaster = new WsBroadcaster(9099);
  logger.info('Live monitoring dashboard at http://localhost:9099');

  const evolution = new EvolutionLoop(config);
  const executor = new ScenarioExecutor(appUrls);
  void broadcaster; // keep reference alive

  const executeScenario = async (chromosome: Chromosome) => {
    logger.info(`Executing chromosome ${chromosome.id}`, { generation: chromosome.generation, geneCount: chromosome.genes.length });
    try {
      const result = await executor.execute(chromosome);
      logger.info(`Chromosome ${chromosome.id} completed`, {
        passed: result.passed,
        durationMs: result.durationMs,
        exceptions: result.uncaughtExceptions.length,
        apiErrors: result.apiErrors.length,
      });
      return result;
    } catch (err) {
      logger.error(`Chromosome ${chromosome.id} crashed`, { error: err instanceof Error ? err.message : String(err) });
      throw err;
    }
  };

  const reports = await evolution.evolve(executeScenario, (report) => {
    logger.info(`Generation ${report.generation} complete`, {
      bestFitness: report.bestFitness,
      averageFitness: report.averageFitness,
      worstFitness: report.worstFitness,
      diversityScore: report.diversityScore,
      mutationRate: report.mutationRate,
    });
  });

  logger.info('Evolution complete', { totalGenerations: reports.length });

  try {
    evolution.saveState('./reports/populations');
    logger.info('Population state saved');
  } catch (err) {
    logger.error('Failed to save population state', { error: err instanceof Error ? err.message : String(err) });
  }

  logger.info('Shutting down dashboard...');
  broadcaster.shutdown();
  logger.info('Evolution run finished.');
  setTimeout(() => process.exit(0), 500);

  try {
    logger.info('Generating HTML report...');
    // Report generation is handled inside EvolutionLoop
  } catch (err) {
    logger.error('Failed to generate report', { error: err instanceof Error ? err.message : String(err) });
  }
}

main().catch((err) => {
  logger.error('Fatal error in evolution loop', { error: err instanceof Error ? err.message : String(err), stack: err instanceof Error ? err.stack : undefined });
  process.exit(1);
});
