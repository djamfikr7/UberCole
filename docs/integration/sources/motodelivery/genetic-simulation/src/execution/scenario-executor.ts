import { chromium, type Browser, type BrowserContext } from '@playwright/test';
import type { Chromosome, Gene, ScenarioResult, StepResult } from '../types/index.js';
import { CustomerActor, DriverActor, MerchantActor, AdminActor } from '../actors/index.js';
import type { BaseActor } from '../actors/base-actor.js';
import { FaultInjector } from './fault-injector.js';
import { ResultCollector } from './result-collector.js';
import { EvolutionEventBus } from '../reporting/event-bus.js';

export interface AppUrls {
  customer: string;
  driver: string;
  merchant: string;
  admin: string;
  backend: string;
}

export class ScenarioExecutor {
  private faultInjector = new FaultInjector();
  private resultCollector = new ResultCollector();
  private eventBus = EvolutionEventBus.getInstance();

  constructor(private appUrls: AppUrls) {}

  async execute(chromosome: Chromosome): Promise<ScenarioResult> {
    const result = this.resultCollector.createEmptyResult(chromosome.id, chromosome.generation);
    const startTime = Date.now();

    const browsers: Map<string, Browser> = new Map();
    const contexts: Map<string, BrowserContext> = new Map();
    const actors: Map<string, BaseActor> = new Map();

    try {
      const actorTypes = new Set(chromosome.genes.map((g) => g.actor).filter((a) => a !== 'system'));
      for (const actorType of actorTypes) {
        const browser = await chromium.launch({
          headless: true,
          executablePath: process.env.CHROMIUM_PATH || 'C:\\Users\\me\\AppData\\Local\\ms-playwright\\chromium-1200\\chrome-win64\\chrome.exe',
        });
        browsers.set(actorType, browser);
        const context = await browser.newContext({
          viewport: { width: 1280, height: 720 },
          permissions: ['geolocation'],
          geolocation: { latitude: 36.7538, longitude: 3.0588 },
          recordVideo: { dir: './reports/videos/' },
        });
        const page = await context.newPage();
        const actorId = `${actorType}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        contexts.set(actorId, context);

        const url = this.getActorUrl(actorType);
        const actor = this.createActor(actorType, { context, page, actorType, actorId, baseUrl: url });
        actors.set(actorId, actor);
      }

      // Execute genes in sequence
      for (let i = 0; i < chromosome.genes.length; i++) {
        const gene = chromosome.genes[i]!;
        const stepStart = Date.now();
        const actorEntry = Array.from(actors.entries()).find(([_, a]) => a['ctx'].actorType === gene.actor);
        const actor = actorEntry?.[1];

        if (gene.timing.delay_ms > 0) {
          await new Promise((r) => setTimeout(r, gene.timing.delay_ms));
        }

        let faultCleanup: (() => Promise<void>) | undefined;
        if (gene.inject_fault && actor) {
          faultCleanup = await this.faultInjector.inject(actor['ctx'].context, gene.inject_fault, gene.actor);
          result.faultsInjected++;
        }

        const stateBefore = actor ? actor.getState() : 'system';
        let passed = true;
        let error: string | undefined;

        this.eventBus.emitEvent({
          type: 'step_start',
          timestamp: new Date().toISOString(),
          data: { chromosomeId: chromosome.id, stepIndex: i, actor: gene.actor, action: gene.action },
        });

        try {
          if (gene.actor === 'system') {
            await this.executeSystemGene(gene);
          } else if (actor) {
            await this.executeActorGene(actor, gene);
          }
        } catch (err) {
          passed = false;
          error = err instanceof Error ? err.message : String(err);
        }

        if (faultCleanup) {
          try { await faultCleanup(); } catch { /* ignore */ }
        }

        const stateAfter = actor ? actor.getState() : 'system';
        const screenshotPath = actor ? await actor['screenshot'](`step_${i}`) : undefined;
        if (screenshotPath) result.screenshots.push(screenshotPath);

        const stepResult: StepResult = {
          stepIndex: i,
          geneId: gene.id,
          actor: gene.actor,
          action: gene.action,
          passed,
          durationMs: Date.now() - stepStart,
          error,
          screenshotPath,
          stateBefore,
          stateAfter,
        };

        this.resultCollector.addStep(result, stepResult);

        this.eventBus.emitEvent({
          type: 'step_complete',
          timestamp: new Date().toISOString(),
          data: { chromosomeId: chromosome.id, stepIndex: i, actor: gene.actor, action: gene.action, passed, error },
        });

        // Merge actor logs and errors
        if (actor) {
          this.resultCollector.mergeActorResults(
            result,
            gene.actor,
            actor.getLogs(),
            actor.getExceptions(),
            actor.getConsoleErrors(),
            actor.getApiErrors()
          );
        }
      }
    } catch (err) {
      result.passed = false;
      result.logs.push({
        timestamp: new Date().toISOString(),
        level: 'error',
        actor: 'system',
        action: 'execute',
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      // Cleanup contexts
      for (const [, context] of contexts) {
        try {
          await context.close();
        } catch { /* ignore */ }
      }
      // Cleanup browsers
      for (const [, browser] of browsers) {
        try {
          await browser.close();
        } catch { /* ignore */ }
      }
    }

    result.durationMs = Date.now() - startTime;
    return this.resultCollector.finalize(result);
  }

  private getActorUrl(actorType: string): string {
    switch (actorType) {
      case 'customer': return this.appUrls.customer;
      case 'driver': return this.appUrls.driver;
      case 'merchant': return this.appUrls.merchant;
      case 'admin': return this.appUrls.admin;
      default: return this.appUrls.backend;
    }
  }

  private createActor(actorType: string, ctx: any): BaseActor {
    switch (actorType) {
      case 'customer': return new CustomerActor(ctx);
      case 'driver': return new DriverActor(ctx);
      case 'merchant': return new MerchantActor(ctx);
      case 'admin': return new AdminActor(ctx);
      default: throw new Error(`Unknown actor type: ${actorType}`);
    }
  }

  private async executeActorGene(actor: BaseActor, gene: Gene): Promise<void> {
    const method = (actor as any)[gene.action];
    if (typeof method !== 'function') {
      throw new Error(`Actor ${gene.actor} does not have action ${gene.action}`);
    }
    await method.call(actor, gene.parameters);
  }

  private async executeSystemGene(_gene: Gene): Promise<void> {
    // System genes are executed as fault injection or global actions
    // Most are handled per-actor during their gene execution
    await new Promise((r) => setTimeout(r, 500));
  }
}
