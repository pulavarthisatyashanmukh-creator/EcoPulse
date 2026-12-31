import { buildOptimizationContext, evaluateGridCandidates } from './candidateGenerator';
import type {
  ConstraintRelaxationOption,
  EvaluatedCandidate,
  PlanningConstraints,
  TargetGoalStatus,
} from './optimizationTypes';
import type { QuantifiedFootprintSummary } from '@/calculations';
import type { EmissionFactorRegistry } from '@/services/emissionFactorService';

export function classifyGoalStatus(input: {
  hasValidData: boolean;
  hasConflict: boolean;
  targetReductionPct: number;
  maxAchievableReductionPct: number;
  feasibleCount: number;
  primaryCandidate: EvaluatedCandidate | null;
}): TargetGoalStatus {
  if (!input.hasValidData) return 'INSUFFICIENT_DATA';
  if (input.hasConflict) return 'CONFLICTING_CONSTRAINTS';
  if (input.targetReductionPct <= 0) return 'TARGET_ALREADY_ACHIEVED';
  if (input.feasibleCount === 0 || !input.primaryCandidate) return 'UNACHIEVABLE';

  if (
    input.primaryCandidate.maxNormalizedIntervention >= 0.9 ||
    input.maxAchievableReductionPct - input.targetReductionPct <= 3
  ) {
    return 'NEAR_LIMITS';
  }
  return 'ACHIEVABLE';
}

export function findBindingConstraints(
  constraints: PlanningConstraints,
  maxAchievableReductionPct: number,
  targetReductionPct: number,
  eligibleBuildingsCount: number,
  totalBuildingsCount: number,
): string[] {
  const list: string[] = [];
  if (constraints.electricityLocked) {
    list.push(`Electricity reduction is locked at ${constraints.lockedElectricityReductionPct}%.`);
  } else if (constraints.maxElectricityReductionPct < 50) {
    list.push(`Electricity reduction cap is limited to ${constraints.maxElectricityReductionPct}% (below 50% default).`);
  }
  if (eligibleBuildingsCount < totalBuildingsCount) {
    list.push(`Only ${eligibleBuildingsCount} of ${totalBuildingsCount} buildings are eligible for electricity reductions.`);
  }
  if (constraints.transportLocked) {
    list.push(`Green commuting shift is locked at ${constraints.lockedTransportShiftPct}%.`);
  } else if (constraints.maxTransportShiftPct < 60) {
    list.push(`Green commuting shift cap is limited to ${constraints.maxTransportShiftPct}% (below 60% default).`);
  }
  if (constraints.commuteShiftSource !== 'both') {
    list.push(`Commuting shift applies only to ${constraints.commuteShiftSource} (excludes the other private vehicle mode).`);
  }
  if (
    maxAchievableReductionPct < targetReductionPct &&
    (constraints.commuteShiftTarget === 'M01' || constraints.commuteShiftTarget === 'M02')
  ) {
    list.push(`Bus destination (${constraints.commuteShiftTarget}) still carries 46 g CO2e/p-km lifecycle emissions.`);
  }
  return list;
}

/**
 * Evaluates relaxing ONE constraint at a time to quantify exact extra savings available.
 */
export function computeRelaxationOptions(
  snapshot: QuantifiedFootprintSummary,
  registry: EmissionFactorRegistry,
  constraints: PlanningConstraints,
  tariff: number,
  currentMaxSavingsKg: number,
): ConstraintRelaxationOption[] {
  const options: ConstraintRelaxationOption[] = [];

  const testRelaxation = (
    id: string,
    label: string,
    detail: string,
    nextConstraints: PlanningConstraints,
  ) => {
    const ctx = buildOptimizationContext(snapshot, registry, nextConstraints, tariff);
    if (!ctx.valid || ctx.baselineFootprintKgCo2e <= 0) return;
    const all = evaluateGridCandidates(ctx, 0);
    const maxSavings = all.reduce(
      (best, c) => (c.avoidedEmissionsKgCo2e > best ? c.avoidedEmissionsKgCo2e : best),
      0,
    );
    const delta = maxSavings - currentMaxSavingsKg;
    if (delta > 1e-2) {
      options.push({
        id,
        label,
        additionalSavingsKgCo2e: delta,
        newMaxReductionPct: (maxSavings / ctx.baselineFootprintKgCo2e) * 100,
        detail,
      });
    }
  };

  if (constraints.electricityLocked || constraints.maxElectricityReductionPct < 50) {
    testRelaxation(
      'relax-elec',
      'Raise electricity limit to 50% (unlocked)',
      'Allows up to 50% reduction across currently eligible buildings.',
      { ...constraints, electricityLocked: false, maxElectricityReductionPct: 50 },
    );
  }

  if (
    constraints.eligibleBuildingIds.length > 0 ||
    constraints.excludedBuildingIds.length > 0
  ) {
    testRelaxation(
      'relax-buildings',
      'Include all campus buildings',
      'Removes building exclusions so all B01–B08 blocks participate.',
      { ...constraints, eligibleBuildingIds: [], excludedBuildingIds: [] },
    );
  }

  if (constraints.transportLocked || constraints.maxTransportShiftPct < 60) {
    testRelaxation(
      'relax-transport',
      'Raise commuting shift limit to 60% (unlocked)',
      'Allows up to 60% shift from selected private vehicle modes.',
      { ...constraints, transportLocked: false, maxTransportShiftPct: 60 },
    );
  }

  if (constraints.commuteShiftSource !== 'both') {
    testRelaxation(
      'relax-source',
      'Include both Car & Two-wheeler',
      'Expands eligible private vehicle pool to both M03 and M04.',
      { ...constraints, commuteShiftSource: 'both' },
    );
  }

  if (constraints.commuteShiftTarget !== 'M05' && constraints.commuteShiftTarget !== 'M06') {
    testRelaxation(
      'relax-dest-bike',
      'Evaluate Bicycle destination (M05 · EF006)',
      'Uses zero operational tailpipe emissions assumption (subject to distance/safety suitability).',
      { ...constraints, commuteShiftTarget: 'M05' },
    );
  }

  return options.sort((a, b) => b.additionalSavingsKgCo2e - a.additionalSavingsKgCo2e);
}
