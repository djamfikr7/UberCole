// ResultCollector module
import type { ScenarioResult, StepResult, LogEntry } from '../types/index.js';

export class ResultCollector {
  private results: ScenarioResult[] = [];
  private chromosomeHashes: Set<string> = new Set();

  createEmptyResult(chromosomeId: string, generation: number): ScenarioResult {
    return {
      chromosomeId,
      generation,
      passed: true,
      executedAt: new Date().toISOString(),
      durationMs: 0,
      steps: [],
      uncaughtExceptions: [],
      assertionFailures: [],
      consoleErrors: [],
      apiErrors: [],
      uniqueStatesVisited: new Set(),
      rareStateCombinationsHit: 0,
      newCodePathCovered: 0,
      raceConditionsDetected: 0,
      timeoutOccurrences: 0,
      duplicateOfPreviousScenario: false,
      allStepsPassedCleanly: true,
      actorsInvolved: new Set(),
      faultsInjected: 0,
      screenshots: [],
      traces: [],
      videos: [],
      logs: [],
    };
  }

  addStep(result: ScenarioResult, step: StepResult): void {
    result.steps.push(step);
    if (!step.passed) {
      result.passed = false;
      result.allStepsPassedCleanly = false;
    }
    result.actorsInvolved.add(step.actor);
    result.uniqueStatesVisited.add(step.stateAfter);
  }

  mergeActorResults(result: ScenarioResult, actorType: string, logs: LogEntry[], exceptions: ScenarioResult['uncaughtExceptions'], consoleErrors: ScenarioResult['consoleErrors'], apiErrors: ScenarioResult['apiErrors']): void {
    result.logs.push(...logs);
    result.uncaughtExceptions.push(...exceptions);
    result.consoleErrors.push(...consoleErrors);
    result.apiErrors.push(...apiErrors);
    result.actorsInvolved.add(actorType);
  }

  detectDuplicates(result: ScenarioResult): void {
    const hash = result.steps.map((s) => `${s.actor}:${s.action}:${s.passed}`).join('>');
    if (this.chromosomeHashes.has(hash)) {
      result.duplicateOfPreviousScenario = true;
    } else {
      this.chromosomeHashes.add(hash);
    }
  }

  detectRaceConditions(result: ScenarioResult): void {
    const stateTransitions = result.steps.map((s) => s.stateAfter);
    const transitionCounts = new Map<string, number>();
    for (let i = 0; i < stateTransitions.length - 1; i++) {
      const key = `${stateTransitions[i]}->${stateTransitions[i + 1]}`;
      transitionCounts.set(key, (transitionCounts.get(key) || 0) + 1);
    }
    for (const count of transitionCounts.values()) {
      if (count > 1) {
        result.raceConditionsDetected += 1;
      }
    }
  }

  finalize(result: ScenarioResult): ScenarioResult {
    result.durationMs = result.steps.reduce((sum, s) => sum + s.durationMs, 0);
    result.faultsInjected = result.steps.filter((s) => s.error?.includes('fault')).length;
    this.detectDuplicates(result);
    this.detectRaceConditions(result);
    this.results.push(result);
    return result;
  }

  getResults(): ScenarioResult[] {
    return this.results;
  }

  getBestResults(count: number): ScenarioResult[] {
    return this.results
      .filter((r) => r.uncaughtExceptions.length > 0 || r.assertionFailures.length > 0 || r.apiErrors.length > 0)
      .slice(0, count);
  }

  saveReports(path: string): void {
    const fs = require('fs');
    fs.mkdirSync(path, { recursive: true });
    fs.writeFileSync(`${path}/results.json`, JSON.stringify(this.results, (_key, value) => {
      if (value instanceof Set) return Array.from(value);
      return value;
    }, 2));
  }
}
