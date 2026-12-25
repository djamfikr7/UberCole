import type { Chromosome, ScenarioResult } from '../types/index.js';
import { PopulationManager, type PopulationConfig } from './population-manager.js';
import { GeneticOperators, type OperatorConfig } from './operators.js';
import { FitnessEvaluator } from './fitness-evaluator.js';
import { ScenarioDeduplicator, type DeduplicationConfig } from './deduplicator.js';
import { SmartSeeder, type SeedingConfig } from './smart-seeder.js';
import { EvolutionEventBus } from '../reporting/event-bus.js';
import { ReportGenerator } from '../reporting/report-generator.js';
import * as fs from 'fs';
import * as path from 'path';

export interface EvolutionConfig {
  population: PopulationConfig;
  operators: OperatorConfig;
  deduplication?: DeduplicationConfig;
  seeding?: SeedingConfig;
  maxGenerations: number;
  fitnessStagnationThreshold: number;
  adaptiveMutation: boolean;
  enableDeduplication: boolean;
  enableSmartSeeding: boolean;
}

export interface GenerationReport {
  generation: number;
  bestFitness: number;
  averageFitness: number;
  worstFitness: number;
  bestChromosomeId: string;
  mutationRate: number;
  crossoverRate: number;
  diversityScore: number;
}

export class EvolutionLoop {
  private populationManager: PopulationManager;
  private operators: GeneticOperators;
  private fitnessEvaluator: FitnessEvaluator;
  private deduplicator: ScenarioDeduplicator;
  private smartSeeder: SmartSeeder;
  private eventBus = EvolutionEventBus.getInstance();
  private reportGenerator = new ReportGenerator();
  private fitnessHistory: number[] = [];
  private generationReports: GenerationReport[] = [];

  constructor(private config: EvolutionConfig) {
    this.populationManager = new PopulationManager(config.population);
    this.operators = new GeneticOperators(config.operators);
    this.fitnessEvaluator = new FitnessEvaluator();
    this.deduplicator = new ScenarioDeduplicator(config.deduplication || { similarityThreshold: 0.85, maxDuplicatesPerGeneration: 5 });
    this.smartSeeder = new SmartSeeder(config.seeding);
  }

  initialize(): void {
    let seeds = this.config.population.seedChromosomes || [];
    if (this.config.enableSmartSeeding) {
      const smartSeeds = this.smartSeeder.generateFromStateMachine();
      seeds = [...seeds, ...smartSeeds];
    }
    this.populationManager.initializeGenerationZero();
  }

  async runGeneration(
    executeScenario: (chromosome: Chromosome) => Promise<ScenarioResult>
  ): Promise<GenerationReport> {
    const population = this.populationManager.getCurrentPopulation();
    const fitnessMap = new Map<string, number>();
    const results: ScenarioResult[] = [];

    this.eventBus.emitEvent({
      type: 'generation_start',
      timestamp: new Date().toISOString(),
      data: { generation: population.generation, chromosomeCount: population.chromosomes.length },
    });

    // Execute all chromosomes in parallel batches
    const batchSize = 4;
    for (let i = 0; i < population.chromosomes.length; i += batchSize) {
      const batch = population.chromosomes.slice(i, i + batchSize);
      const batchResults = await Promise.all(batch.map(async (c) => {
        this.eventBus.emitEvent({
          type: 'chromosome_start',
          timestamp: new Date().toISOString(),
          data: { id: c.id, geneCount: c.genes.length, actors: [...new Set(c.genes.map(g => g.actor))] },
        });
        const result = await executeScenario(c);
        const fitness = this.fitnessEvaluator.evaluate(result);
        this.eventBus.emitEvent({
          type: 'chromosome_complete',
          timestamp: new Date().toISOString(),
          data: { id: c.id, geneCount: c.genes.length, actors: [...new Set(c.genes.map(g => g.actor))], pass: result.passed, fitness: fitness.total },
        });
        return { result, fitness };
      }));
      for (const { result, fitness } of batchResults) {
        fitnessMap.set(result.chromosomeId, fitness.total);
        results.push(result);

        if (result.uncaughtExceptions.length > 0 || result.apiErrors.length > 0) {
          this.reportGenerator.registerBug(result);
          this.eventBus.emitEvent({
            type: 'bug_found',
            timestamp: new Date().toISOString(),
            data: {
              chromosomeId: result.chromosomeId,
              generation: result.generation,
              message: result.uncaughtExceptions[0]?.message || result.apiErrors[0]?.url,
            },
          });
        }
      }
    }

    // Sort by fitness
    const sorted = population.chromosomes
      .map((c) => ({ chromosome: c, fitness: fitnessMap.get(c.id) ?? 0 }))
      .sort((a, b) => b.fitness - a.fitness);

    const bestFitness = sorted[0]?.fitness ?? 0;
    const worstFitness = sorted[sorted.length - 1]?.fitness ?? 0;
    const averageFitness = sorted.reduce((sum, s) => sum + s.fitness, 0) / sorted.length;

    this.fitnessHistory.push(bestFitness);

    // Adaptive mutation
    let mutationRate = this.config.operators.mutationRate;
    if (this.config.adaptiveMutation && this.fitnessHistory.length >= 3) {
      const recent = this.fitnessHistory.slice(-3);
      if (recent[0] === recent[1] && recent[1] === recent[2]) {
        mutationRate = Math.min(0.5, mutationRate + 0.05);
      } else if (recent[2]! > recent[1]! && recent[1]! > recent[0]!) {
        mutationRate = Math.max(0.05, mutationRate - 0.02);
      }
    }

    // Elitism
    const eliteCount = this.populationManager.getEliteCount();
    const elites = sorted.slice(0, eliteCount).map((s) => s.chromosome);

    // Generate offspring
    const offspring: Chromosome[] = [];
    while (offspring.length < this.config.population.size - eliteCount) {
      const parentA = this.operators.tournamentSelection(population.chromosomes, fitnessMap);
      const parentB = this.operators.tournamentSelection(population.chromosomes, fitnessMap);
      const [childA, childB] = this.operators.twoPointCrossover(parentA, parentB);
      offspring.push(this.operators.mutate(childA));
      if (offspring.length < this.config.population.size - eliteCount) {
        offspring.push(this.operators.mutate(childB));
      }
    }

    let nextGenerationChromosomes = [...elites, ...offspring];

    // Deduplication
    if (this.config.enableDeduplication) {
      nextGenerationChromosomes = this.deduplicator.deduplicatePopulation(nextGenerationChromosomes);
      // Fill back to target size if deduplication removed too many
      while (nextGenerationChromosomes.length < this.config.population.size) {
        const source = nextGenerationChromosomes[Math.floor(Math.random() * nextGenerationChromosomes.length)] || elites[0];
        if (!source) break;
        nextGenerationChromosomes.push(this.operators.mutate(source));
      }
    }

    const nextGeneration = this.populationManager.createNextGeneration(nextGenerationChromosomes);

    // Calculate diversity
    const geneSequences = nextGeneration.chromosomes.map((c) => c.genes.map((g) => `${g.actor}:${g.action}`).join('|'));
    const uniqueSequences = new Set(geneSequences);
    const diversityScore = uniqueSequences.size / geneSequences.length;

    const report: GenerationReport = {
      generation: population.generation,
      bestFitness,
      averageFitness,
      worstFitness,
      bestChromosomeId: sorted[0]?.chromosome.id ?? '',
      mutationRate,
      crossoverRate: this.config.operators.crossoverRate,
      diversityScore,
    };

    this.generationReports.push(report);
    this.reportGenerator.addGenerationReport(report);

    this.eventBus.emitEvent({
      type: 'generation_complete',
      timestamp: new Date().toISOString(),
      data: { ...report },
    });

    return report;
  }

  async evolve(
    executeScenario: (chromosome: Chromosome) => Promise<ScenarioResult>,
    onGenerationComplete?: (report: GenerationReport) => void
  ): Promise<GenerationReport[]> {
    this.initialize();
    for (let gen = 0; gen < this.config.maxGenerations; gen++) {
      const report = await this.runGeneration(executeScenario);
      if (onGenerationComplete) onGenerationComplete(report);
      if (this.shouldTerminate()) break;
    }

    this.eventBus.emitEvent({
      type: 'evolution_complete',
      timestamp: new Date().toISOString(),
      data: { totalGenerations: this.generationReports.length },
    });

    this.reportGenerator.generateHtml();
    return this.generationReports;
  }

  shouldTerminate(): boolean {
    if (this.fitnessHistory.length < this.config.fitnessStagnationThreshold) return false;
    const recent = this.fitnessHistory.slice(-this.config.fitnessStagnationThreshold);
    const first = recent[0]!;
    // Require exact stagnation (all values identical) and at least 3 generations
    return recent.length >= 3 && recent.every((f) => f === first);
  }

  getReports(): GenerationReport[] {
    return this.generationReports;
  }

  saveState(basePath: string): void {
    fs.mkdirSync(basePath, { recursive: true });
    this.populationManager.saveToDisk(basePath);
    const reportsFile = path.join(basePath, 'reports.json');
    fs.writeFileSync(reportsFile, JSON.stringify(this.generationReports, null, 2));
  }
}
