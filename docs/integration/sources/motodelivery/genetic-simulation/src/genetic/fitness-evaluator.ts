import type { ScenarioResult, FitnessScore } from '../types/index.js';

export class FitnessEvaluator {
  private knownStates: Set<string> = new Set();
  private knownPaths: Set<string> = new Set();

  evaluate(result: ScenarioResult): FitnessScore {
    const breakdown = {
      bugDiscovery: 0,
      stateCoverage: 0,
      pathDiversity: 0,
      timingAnomalies: 0,
      complexityBonus: 0,
      negativeFitness: 0,
    };

    // 1. Bug discovery (highest reward)
    breakdown.bugDiscovery += result.uncaughtExceptions.length * 100;
    breakdown.bugDiscovery += result.assertionFailures.length * 80;
    breakdown.bugDiscovery += result.consoleErrors.length * 20;
    breakdown.bugDiscovery += result.apiErrors.length * 50;

    // 2. State coverage
    const newStates = Array.from(result.uniqueStatesVisited).filter((s) => !this.knownStates.has(s));
    breakdown.stateCoverage += newStates.length * 10;
    breakdown.stateCoverage += result.rareStateCombinationsHit * 30;
    newStates.forEach((s) => this.knownStates.add(s));

    // 3. Path diversity
    const pathKey = result.steps.map((s) => `${s.actor}:${s.action}`).join('->');
    if (!this.knownPaths.has(pathKey)) {
      breakdown.pathDiversity += 40;
      this.knownPaths.add(pathKey);
    }
    breakdown.pathDiversity += result.newCodePathCovered * 40;

    // 4. Timing anomalies
    breakdown.timingAnomalies += result.raceConditionsDetected * 90;
    breakdown.timingAnomalies += result.timeoutOccurrences * 25;

    // 5. Negative fitness
    if (result.duplicateOfPreviousScenario) {
      breakdown.negativeFitness += 50;
    }
    if (result.allStepsPassedCleanly && result.uncaughtExceptions.length === 0) {
      breakdown.negativeFitness += 5;
    }

    // 6. Complexity bonus
    breakdown.complexityBonus += result.actorsInvolved.size * 5;
    breakdown.complexityBonus += result.faultsInjected * 15;

    const total =
      breakdown.bugDiscovery +
      breakdown.stateCoverage +
      breakdown.pathDiversity +
      breakdown.timingAnomalies +
      breakdown.complexityBonus -
      breakdown.negativeFitness;

    return {
      chromosomeId: result.chromosomeId,
      total: Math.max(0, total),
      breakdown,
    };
  }

  resetGlobalKnowledge(): void {
    this.knownStates.clear();
    this.knownPaths.clear();
  }
}
