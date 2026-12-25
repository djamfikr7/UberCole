import { randomUUID } from 'crypto';
import type { Chromosome, Gene, ActorType } from '../types/index.js';
import { getGeneDefinition, allGeneDefinitions } from '../genes/index.js';

export class ChromosomeEncoder {
  static encode(chromosome: Chromosome): string {
    return JSON.stringify(chromosome, null, 2);
  }

  static decode(json: string): Chromosome {
    const parsed = JSON.parse(json) as Chromosome;
    ChromosomeEncoder.validate(parsed);
    return parsed;
  }

  static validate(chromosome: Chromosome): void {
    if (!chromosome.id || !Array.isArray(chromosome.genes)) {
      throw new Error('Invalid chromosome: missing id or genes array');
    }
    for (const gene of chromosome.genes) {
      if (!gene.id || !gene.actor || !gene.action) {
        throw new Error(`Invalid gene in chromosome ${chromosome.id}: missing id, actor, or action`);
      }
      const def = getGeneDefinition(gene.actor as ActorType, gene.action);
      if (!def) {
        throw new Error(`Unknown gene action: ${gene.actor}.${gene.action}`);
      }
    }
  }

  static createRandom(generation: number, minGenes = 5, maxGenes = 20): Chromosome {
    const geneCount = minGenes + Math.floor(Math.random() * (maxGenes - minGenes + 1));
    const genes: Gene[] = [];
    for (let i = 0; i < geneCount; i++) {
      const def = allGeneDefinitions[Math.floor(Math.random() * allGeneDefinitions.length)]!;
      const parameters = ChromosomeEncoder.generateParameters(def);
      genes.push({
        id: randomUUID(),
        actor: def.actor,
        action: def.action,
        parameters,
        timing: {
          delay_ms: Math.floor(Math.random() * 5000),
          timeout_ms: 10000 + Math.floor(Math.random() * 20000),
        },
        inject_fault: Math.random() < 0.05 ? {
          type: ['network_delay', 'network_disconnect', 'websocket_disconnect'][Math.floor(Math.random() * 3)]!,
          target: def.actor,
          duration_ms: 5000 + Math.floor(Math.random() * 25000),
        } : null,
      });
    }
    return {
      id: randomUUID(),
      generation,
      genes,
      metadata: {
        createdAt: new Date().toISOString(),
        parentIds: null,
        mutationCount: 0,
        crossoverPoint: null,
      },
    };
  }

  static generateParameters(def: { parameterSchema: Record<string, string>; defaultParameters: Record<string, unknown>; validValues?: Record<string, unknown[]> }): Record<string, unknown> {
    const params: Record<string, unknown> = {};
    for (const [key, type] of Object.entries(def.parameterSchema)) {
      if (def.validValues?.[key]) {
        const values = def.validValues[key]!;
        params[key] = values[Math.floor(Math.random() * values.length)]!;
      } else if (type === 'string') {
        params[key] = def.defaultParameters[key] ?? '';
      } else if (type === 'number') {
        params[key] = def.defaultParameters[key] ?? 0;
      } else if (type === 'boolean') {
        params[key] = def.defaultParameters[key] ?? Math.random() < 0.5;
      } else if (type === 'array') {
        params[key] = def.defaultParameters[key] ?? [];
      } else if (type === 'object') {
        params[key] = def.defaultParameters[key] ?? {};
      }
    }
    return params;
  }

  static clone(chromosome: Chromosome, generation: number): Chromosome {
    return {
      id: randomUUID(),
      generation,
      genes: chromosome.genes.map((g) => ({ ...g, id: randomUUID() })),
      metadata: {
        createdAt: new Date().toISOString(),
        parentIds: null,
        mutationCount: chromosome.metadata.mutationCount,
        crossoverPoint: null,
      },
    };
  }
}
