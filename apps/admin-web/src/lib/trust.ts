/**
 * Trust & Safety types and display helpers.
 * Mirrors the payloads of `apps/backend/src/routes/trust.routes.ts`
 * (`DriverTrustScanRow` from `driver-trust.service.ts`).
 */

export type TrustStage =
  | 'NORMAL'
  | 'WATCH'
  | 'WARNING'
  | 'PROBATION'
  | 'SUSPENSION_REVIEW'
  | 'SUSPENDED';

export type FlagSeverity = 'LOW' | 'MEDIUM' | 'HIGH';

export type RiskFlagCode =
  | 'FARE_FARMING'
  | 'SAME_PHONE_COLLUSION'
  | 'UNCONFIRMED_CASH'
  | 'HIGH_CANCELLATION'
  | 'LOW_RATING'
  | 'REPEATED_COMPLAINTS'
  | 'LATE_CONFIRMATIONS'
  | 'REPEAT_SUSPENSIONS';

export type RecommendedAction =
  | 'NONE'
  | 'MONITOR'
  | 'WARN'
  | 'PROBATION_ONLY'
  | 'TEMPORARY_SUSPENSION'
  | 'PERMANENT_SUSPENSION';

export interface RiskFlag {
  code: RiskFlagCode;
  severity: FlagSeverity;
  detail: string;
}

export interface TrustDriver {
  driverProfileId: string;
  userId: string;
  fullName: string;
  status: string;
  /** 0 (untrustworthy) .. 100 (excellent) */
  score: number;
  stage: TrustStage;
  flags: RiskFlag[];
  components: Record<string, number>;
  recommendedAction: RecommendedAction;
  reasons: string[];
  applied?: { suspensionId: string; type: 'TEMPORARY' | 'PERMANENT' } | null;
}

export interface TrustSummary {
  scanned: number;
  normal: number;
  watch: number;
  warning: number;
  probation: number;
  review: number;
  suspended: number;
}

export interface TrustDriversResponse {
  drivers: TrustDriver[];
  summary: TrustSummary;
}

export interface TrustScanResponse {
  applied: number;
  drivers: TrustDriver[];
}

export type BadgeVariant = 'neutral' | 'success' | 'danger' | 'warning' | 'info';

/** Ladder colour: healthy → informational → warning → danger. */
export function stageVariant(stage: TrustStage): BadgeVariant {
  switch (stage) {
    case 'NORMAL':
      return 'success';
    case 'WATCH':
      return 'info';
    case 'WARNING':
    case 'PROBATION':
      return 'warning';
    case 'SUSPENSION_REVIEW':
    case 'SUSPENDED':
      return 'danger';
  }
}

export function severityVariant(severity: FlagSeverity): BadgeVariant {
  if (severity === 'HIGH') return 'danger';
  if (severity === 'MEDIUM') return 'warning';
  return 'neutral';
}

/** Shared score colour used by the table bar and the drawer. */
export function scoreTextClass(score: number): string {
  if (score >= 75) return 'text-secondary';
  if (score >= 45) return 'text-accent';
  return 'text-danger';
}

export function scoreBarClass(score: number): string {
  if (score >= 75) return 'bg-secondary';
  if (score >= 45) return 'bg-accent';
  return 'bg-danger';
}

export function humanize(value: string): string {
  return value
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export const STAGE_LADDER: TrustStage[] = [
  'NORMAL',
  'WATCH',
  'WARNING',
  'PROBATION',
  'SUSPENSION_REVIEW',
  'SUSPENDED',
];
