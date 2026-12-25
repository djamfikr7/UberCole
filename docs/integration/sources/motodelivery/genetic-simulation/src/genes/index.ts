import { customerGenes } from './customer.js';
import { driverGenes } from './driver.js';
import { merchantGenes } from './merchant.js';
import { adminGenes } from './admin.js';
import { systemGenes } from './system.js';
import type { GeneDefinition, ActorType } from '../types/index.js';

export const allGeneDefinitions: GeneDefinition[] = [
  ...customerGenes,
  ...driverGenes,
  ...merchantGenes,
  ...adminGenes,
  ...systemGenes,
];

export const genePoolByActor: Record<ActorType, GeneDefinition[]> = {
  customer: customerGenes,
  driver: driverGenes,
  merchant: merchantGenes,
  admin: adminGenes,
  system: systemGenes,
};

export function getGeneDefinition(actor: ActorType, action: string): GeneDefinition | undefined {
  return allGeneDefinitions.find((g) => g.actor === actor && g.action === action);
}

export function getRandomGeneDefinition(actor?: ActorType): GeneDefinition {
  const pool = actor ? genePoolByActor[actor] : allGeneDefinitions;
  return pool[Math.floor(Math.random() * pool.length)]!;
}

export * from './customer.js';
export * from './driver.js';
export * from './merchant.js';
export * from './admin.js';
export * from './system.js';
