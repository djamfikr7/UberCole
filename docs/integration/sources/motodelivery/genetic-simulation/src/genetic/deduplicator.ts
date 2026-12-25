import { randomUUID } from 'crypto';
import type { Chromosome } from '../types/index.js';

export interface DeduplicationConfig {
  similarityThreshold: number; // 0.0 - 1.0, genes match ratio
  maxDuplicatesPerGeneration: number;
}

export class ScenarioDeduplicator {
  private geneSignatureCache: Set<string> = new Set();
  private chromosomeHashes: Map<number, Set<string>> = new Map();

  constructor(private config: DeduplicationConfig) {}

  isDuplicate(chromosome: Chromosome): boolean {
    const signature = this.computeSignature(chromosome);
    if (this.geneSignatureCache.has(signature)) {
      return true;
    }

    const genSet = this.chromosomeHashes.get(chromosome.generation) || new Set<string>();
    if (genSet.has(signature)) {
      return true;
    }

    // Cross-generation fuzzy matching
    for (const [gen, signatures] of this.chromosomeHashes) {
      if (gen === chromosome.generation) continue;
      for (const existingSig of signatures) {
        const similarity = this.calculateSimilarity(signature, existingSig);
        if (similarity >= this.config.similarityThreshold) {
          return true;
        }
      }
    }

    return false;
  }

  register(chromosome: Chromosome): void {
    const signature = this.computeSignature(chromosome);
    this.geneSignatureCache.add(signature);
    const genSet = this.chromosomeHashes.get(chromosome.generation) || new Set<string>();
    genSet.add(signature);
    this.chromosomeHashes.set(chromosome.generation, genSet);
  }

  deduplicatePopulation(chromosomes: Chromosome[]): Chromosome[] {
    const unique: Chromosome[] = [];
    const duplicates: Chromosome[] = [];

    for (const c of chromosomes) {
      if (this.isDuplicate(c)) {
        duplicates.push(c);
      } else {
        this.register(c);
        unique.push(c);
      }
    }

    // Replace duplicates with random mutations of unique ones
    while (duplicates.length > 0 && duplicates.length > this.config.maxDuplicatesPerGeneration) {
      const duplicate = duplicates.pop()!;
      if (unique.length === 0) break;
      const source = unique[Math.floor(Math.random() * unique.length)]!;
      const replacement = this.mutateHeavily(source, duplicate.generation);
      if (!this.isDuplicate(replacement)) {
        this.register(replacement);
        unique.push(replacement);
      }
    }

    return unique;
  }

  private computeSignature(chromosome: Chromosome): string {
    return chromosome.genes.map((g) => `${g.actor}:${g.action}:${this.paramHash(g.parameters)}`).join('>');
  }

  private paramHash(params: Record<string, unknown>): string {
    const keys = Object.keys(params).sort();
    return keys.map((k) => `${k}=${JSON.stringify(params[k])}`).join(',');
  }

  private calculateSimilarity(sigA: string, sigB: string): number {
    const genesA = sigA.split('>');
    const genesB = sigB.split('>');
    const maxLen = Math.max(genesA.length, genesB.length);
    if (maxLen === 0) return 1;

    let matches = 0;
    const minLen = Math.min(genesA.length, genesB.length);
    for (let i = 0; i < minLen; i++) {
      if (genesA[i] === genesB[i]) matches++;
    }

    // Also count actor sequence matches (ignore parameters)
    const actorsA = genesA.map((g) => g.split(':')[0]);
    const actorsB = genesB.map((g) => g.split(':')[0]);
    let actorMatches = 0;
    for (let i = 0; i < Math.min(actorsA.length, actorsB.length); i++) {
      if (actorsA[i] === actorsB[i]) actorMatches++;
    }

    return (matches / maxLen + actorMatches / maxLen) / 2;
  }

  private mutateHeavily(source: Chromosome, generation: number): Chromosome {
    const genes = source.genes.map((g) => ({
      ...g,
      id: randomUUID(),
      parameters: this.perturbParameters(g.parameters),
      timing: {
        delay_ms: Math.max(0, g.timing.delay_ms + Math.floor(Math.random() * 8000) - 4000),
        timeout_ms: Math.max(5000, g.timing.timeout_ms + Math.floor(Math.random() * 10000) - 5000),
      },
    }));

    // Shuffle some genes
    for (let i = genes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [genes[i], genes[j]] = [genes[j]!, genes[i]!];
    }

    return {
      id: randomUUID(),
      generation,
      genes,
      metadata: {
        createdAt: new Date().toISOString(),
        parentIds: [source.id, source.id] as [string, string],
        mutationCount: source.metadata.mutationCount + 3,
        crossoverPoint: null,
      },
    };
  }

  private perturbParameters(params: Record<string, unknown>): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(params)) {
      if (typeof v === 'number') {
        result[k] = Math.max(0, v + Math.floor(Math.random() * 20) - 10);
      } else if (typeof v === 'boolean') {
        result[k] = Math.random() < 0.3 ? !v : v;
      } else {
        result[k] = v;
      }
    }
    return result;
  }

  reset(): void {
    this.geneSignatureCache.clear();
    this.chromosomeHashes.clear();
  }
}
