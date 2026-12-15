import { randomUUID } from 'crypto';
import type { Chromosome, Gene, ActorType } from '../types/index.js';
import { allGeneDefinitions, getGeneDefinition } from '../genes/index.js';

export interface OperatorConfig {
  mutationRate: number;
  crossoverRate: number;
  tournamentSize: number;
}

export class GeneticOperators {
  constructor(private config: OperatorConfig) {}

  tournamentSelection(population: Chromosome[], fitnessMap: Map<string, number>): Chromosome {
    const tournament: Chromosome[] = [];
    for (let i = 0; i < this.config.tournamentSize; i++) {
      tournament.push(population[Math.floor(Math.random() * population.length)]!);
    }
    tournament.sort((a, b) => (fitnessMap.get(b.id) ?? 0) - (fitnessMap.get(a.id) ?? 0));
    return tournament[0]!;
  }

  twoPointCrossover(parentA: Chromosome, parentB: Chromosome): [Chromosome, Chromosome] {
    if (Math.random() > this.config.crossoverRate) {
      return [
        this.cloneWithMeta(parentA, [parentA.id, parentB.id], null),
        this.cloneWithMeta(parentB, [parentA.id, parentB.id], null),
      ];
    }

    const lenA = parentA.genes.length;
    const lenB = parentB.genes.length;
    if (lenA < 2 || lenB < 2) {
      return [
        this.cloneWithMeta(parentA, [parentA.id, parentB.id], null),
        this.cloneWithMeta(parentB, [parentA.id, parentB.id], null),
      ];
    }

    const pointA1 = Math.floor(Math.random() * (lenA - 1)) + 1;
    const pointA2 = Math.floor(Math.random() * (lenA - pointA1)) + pointA1;
    const pointB1 = Math.floor(Math.random() * (lenB - 1)) + 1;
    const pointB2 = Math.floor(Math.random() * (lenB - pointB1)) + pointB1;

    const childAGenes: Gene[] = [
      ...parentA.genes.slice(0, pointA1).map((g) => ({ ...g, id: randomUUID() })),
      ...parentB.genes.slice(pointB1, pointB2).map((g) => ({ ...g, id: randomUUID() })),
      ...parentA.genes.slice(pointA2).map((g) => ({ ...g, id: randomUUID() })),
    ];

    const childBGenes: Gene[] = [
      ...parentB.genes.slice(0, pointB1).map((g) => ({ ...g, id: randomUUID() })),
      ...parentA.genes.slice(pointA1, pointA2).map((g) => ({ ...g, id: randomUUID() })),
      ...parentB.genes.slice(pointB2).map((g) => ({ ...g, id: randomUUID() })),
    ];

    const childA: Chromosome = {
      id: randomUUID(),
      generation: parentA.generation,
      genes: childAGenes,
      metadata: {
        createdAt: new Date().toISOString(),
        parentIds: [parentA.id, parentB.id],
        mutationCount: parentA.metadata.mutationCount + parentB.metadata.mutationCount,
        crossoverPoint: pointA1,
      },
    };

    const childB: Chromosome = {
      id: randomUUID(),
      generation: parentB.generation,
      genes: childBGenes,
      metadata: {
        createdAt: new Date().toISOString(),
        parentIds: [parentA.id, parentB.id],
        mutationCount: parentA.metadata.mutationCount + parentB.metadata.mutationCount,
        crossoverPoint: pointB1,
      },
    };

    return [childA, childB];
  }

  mutate(chromosome: Chromosome): Chromosome {
    const mutatedGenes: Gene[] = [];
    let mutationCount = chromosome.metadata.mutationCount;

    for (const gene of chromosome.genes) {
      if (Math.random() < this.config.mutationRate) {
        mutationCount++;
        const mutationType = Math.random();
        if (mutationType < 0.25) {
          mutatedGenes.push(this.mutateParameter(gene));
        } else if (mutationType < 0.45) {
          mutatedGenes.push(this.insertFaultGene(gene));
        } else if (mutationType < 0.6) {
          mutatedGenes.push(this.mutateTiming(gene));
        } else if (mutationType < 0.75) {
          mutatedGenes.push(this.swapActor(gene));
        } else if (mutationType < 0.9) {
          mutatedGenes.push(gene);
          mutatedGenes.push({ ...gene, id: randomUUID() });
        } else {
          continue;
        }
        continue;
      }
      mutatedGenes.push(gene);
    }

    return {
      id: randomUUID(),
      generation: chromosome.generation,
      genes: mutatedGenes,
      metadata: {
        createdAt: new Date().toISOString(),
        parentIds: chromosome.metadata.parentIds,
        mutationCount,
        crossoverPoint: chromosome.metadata.crossoverPoint,
      },
    };
  }

  private mutateParameter(gene: Gene): Gene {
    const def = getGeneDefinition(gene.actor, gene.action);
    if (!def || !def.validValues) return gene;
    const paramKeys = Object.keys(def.validValues);
    if (paramKeys.length === 0) return gene;
    const targetKey = paramKeys[Math.floor(Math.random() * paramKeys.length)]!;
    const values = def.validValues[targetKey]!;
    const newValue = values[Math.floor(Math.random() * values.length)]!;
    return {
      ...gene,
      id: randomUUID(),
      parameters: { ...gene.parameters, [targetKey]: newValue },
    };
  }

  private insertFaultGene(gene: Gene): Gene {
    const invalidActors: ActorType[] = ['customer', 'driver', 'merchant'];
    const actor = invalidActors.includes(gene.actor as ActorType) ? gene.actor : invalidActors[Math.floor(Math.random() * invalidActors.length)]!;
    const types = ['random', 'bad_auth', 'missing_field', 'wrong_method'];
    return {
      ...gene,
      id: randomUUID(),
      actor: actor as ActorType,
      action: 'invalid_api_call',
      parameters: { type: types[Math.floor(Math.random() * types.length)]! },
      inject_fault: null,
    };
  }

  private mutateTiming(gene: Gene): Gene {
    return {
      ...gene,
      id: randomUUID(),
      timing: {
        delay_ms: Math.max(0, gene.timing.delay_ms + Math.floor(Math.random() * 10000) - 5000),
        timeout_ms: Math.max(5000, gene.timing.timeout_ms + Math.floor(Math.random() * 10000) - 5000),
      },
    };
  }

  private swapActor(gene: Gene): Gene {
    const compatibleActors: ActorType[] = ['customer', 'driver', 'merchant', 'admin'];
    const newActor = compatibleActors[Math.floor(Math.random() * compatibleActors.length)]!;
    const def = allGeneDefinitions.filter((d) => d.actor === newActor)[0];
    if (!def) return gene;
    return {
      id: randomUUID(),
      actor: newActor,
      action: def.action,
      parameters: { ...def.defaultParameters },
      timing: { ...gene.timing },
      inject_fault: gene.inject_fault,
    };
  }

  private cloneWithMeta(parent: Chromosome, parentIds: [string, string], crossoverPoint: number | null): Chromosome {
    return {
      id: randomUUID(),
      generation: parent.generation,
      genes: parent.genes.map((g) => ({ ...g, id: randomUUID() })),
      metadata: {
        createdAt: new Date().toISOString(),
        parentIds,
        mutationCount: parent.metadata.mutationCount,
        crossoverPoint,
      },
    };
  }
}
