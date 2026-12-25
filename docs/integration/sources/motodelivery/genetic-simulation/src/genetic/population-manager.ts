// PopulationManager module
import type { Chromosome, Population } from '../types/index.js';
import { ChromosomeEncoder } from './chromosome-encoder.js';

export interface PopulationConfig {
  size: number;
  minGenes: number;
  maxGenes: number;
  elitismRatio: number;
  seedChromosomes?: Chromosome[];
}

export class PopulationManager {
  private populations: Population[] = [];
  private config: PopulationConfig;

  constructor(config: PopulationConfig) {
    this.config = config;
  }

  initializeGenerationZero(): Population {
    const chromosomes: Chromosome[] = [];
    if (this.config.seedChromosomes) {
      chromosomes.push(...this.config.seedChromosomes.map((c) => ChromosomeEncoder.clone(c, 0)));
    }
    while (chromosomes.length < this.config.size) {
      chromosomes.push(ChromosomeEncoder.createRandom(0, this.config.minGenes, this.config.maxGenes));
    }
    const population: Population = {
      generation: 0,
      chromosomes: chromosomes.slice(0, this.config.size),
      createdAt: new Date().toISOString(),
    };
    this.populations.push(population);
    return population;
  }

  getCurrentPopulation(): Population {
    return this.populations[this.populations.length - 1]!;
  }

  getAllPopulations(): Population[] {
    return [...this.populations];
  }

  createNextGeneration(children: Chromosome[]): Population {
    const current = this.getCurrentPopulation();
    const nextGeneration = current.generation + 1;
    const population: Population = {
      generation: nextGeneration,
      chromosomes: children.map((c) => ({ ...c, generation: nextGeneration })),
      createdAt: new Date().toISOString(),
    };
    this.populations.push(population);
    return population;
  }

  getEliteCount(): number {
    return Math.max(1, Math.floor(this.config.size * this.config.elitismRatio));
  }

  saveToDisk(basePath: string): void {
    import('fs').then(fs => {
      import('path').then(path => {
        fs.mkdirSync(basePath, { recursive: true });
        for (const pop of this.populations) {
          if (!pop) continue;
          const filePath = path.join(basePath, `generation_${pop.generation}.json`);
          fs.writeFileSync(filePath, JSON.stringify(pop, null, 2));
        }
      });
    });
  }

  loadFromDisk(path: string): void {
    const fs = require('fs');
    if (!fs.existsSync(path)) return;
    const files = fs.readdirSync(path).filter((f: string) => f.startsWith('generation_') && f.endsWith('.json'));
    files.sort((a: string, b: string) => {
      const genA = parseInt(a.match(/\d+/)![0]);
      const genB = parseInt(b.match(/\d+/)![0]);
      return genA - genB;
    });
    this.populations = files.map((f: string) => JSON.parse(fs.readFileSync(`${path}/${f}`, 'utf-8')) as Population);
  }
}
