import type { Gene } from './gene.js';

export interface Chromosome {
  id: string;
  generation: number;
  genes: Gene[];
  metadata: {
    createdAt: string;
    parentIds: [string, string] | null;
    mutationCount: number;
    crossoverPoint: number | null;
  };
}

export interface Population {
  generation: number;
  chromosomes: Chromosome[];
  createdAt: string;
}
