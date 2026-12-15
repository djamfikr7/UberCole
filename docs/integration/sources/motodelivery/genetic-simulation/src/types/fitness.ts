export interface ScenarioResult {
  chromosomeId: string;
  generation: number;
  passed: boolean;
  executedAt: string;
  durationMs: number;
  steps: StepResult[];
  uncaughtExceptions: ExceptionRecord[];
  assertionFailures: AssertionRecord[];
  consoleErrors: ConsoleRecord[];
  apiErrors: ApiErrorRecord[];
  uniqueStatesVisited: Set<string>;
  rareStateCombinationsHit: number;
  newCodePathCovered: number;
  raceConditionsDetected: number;
  timeoutOccurrences: number;
  duplicateOfPreviousScenario: boolean;
  allStepsPassedCleanly: boolean;
  actorsInvolved: Set<string>;
  faultsInjected: number;
  screenshots: string[];
  traces: string[];
  videos: string[];
  logs: LogEntry[];
}

export interface StepResult {
  stepIndex: number;
  geneId: string;
  actor: string;
  action: string;
  passed: boolean;
  durationMs: number;
  error?: string;
  screenshotPath?: string;
  stateBefore: string;
  stateAfter: string;
}

export interface ExceptionRecord {
  message: string;
  stack?: string;
  timestamp: string;
  stepIndex: number;
}

export interface AssertionRecord {
  message: string;
  expected: string;
  actual: string;
  timestamp: string;
  stepIndex: number;
}

export interface ConsoleRecord {
  type: 'error' | 'warn' | 'log';
  message: string;
  timestamp: string;
  stepIndex: number;
}

export interface ApiErrorRecord {
  method: string;
  url: string;
  status: number;
  response?: string;
  timestamp: string;
  stepIndex: number;
}

export interface LogEntry {
  timestamp: string;
  level: 'debug' | 'info' | 'warn' | 'error';
  actor: string;
  action: string;
  message: string;
  data?: Record<string, unknown>;
}

export interface FitnessScore {
  chromosomeId: string;
  total: number;
  breakdown: {
    bugDiscovery: number;
    stateCoverage: number;
    pathDiversity: number;
    timingAnomalies: number;
    complexityBonus: number;
    negativeFitness: number;
  };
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
