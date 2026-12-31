import type {
  OptimizationExplanation,
  PlanningConstraints,
  RankedStrategy,
} from './optimizationTypes';
import type { PrecomputedOptimizationContext } from './candidateGenerator';
import { formatNumber } from '@/utils';

export function buildOptimizationExplanation(input: {
  reportingPeriod: string;
  targetReductionPct: number;
  requiredSavingsKgCo2e: number | null;
  targetFootprintKgCo2e: number | null;
  ctx: PrecomputedOptimizationContext;
  constraints: PlanningConstraints;
  totalEvaluated: number;
  feasibleCount: number;
  primaryStrategy: RankedStrategy | null;
  totalBuildingsCount: number;
}): OptimizationExplanation {
  const { ctx, constraints } = input;

  const electricityRange = constraints.electricityLocked
    ? `Locked at ${constraints.lockedElectricityReductionPct}%`
    : `0% to ${constraints.maxElectricityReductionPct}% (step 1%)`;

  const transportRange = constraints.transportLocked
    ? `Locked at ${constraints.lockedTransportShiftPct}%`
    : `0% to ${constraints.maxTransportShiftPct}% (step 1%)`;

  const eligibleBuildingsLabel =
    ctx.eligibleBuildingIdsResolved.length === input.totalBuildingsCount
      ? `All ${input.totalBuildingsCount} buildings`
      : ctx.eligibleBuildingIdsResolved.length === 0
        ? 'No eligible buildings selected'
        : `${ctx.eligibleBuildingIdsResolved.length} of ${input.totalBuildingsCount} (${ctx.eligibleBuildingIdsResolved.join(', ')})`;

  const sourceLabel =
    constraints.commuteShiftSource === 'both'
      ? 'Car (M04) + Two-wheeler (M03)'
      : constraints.commuteShiftSource === 'M04'
        ? 'Car (M04)'
        : 'Two-wheeler (M03)';

  const selectedCandidateSummary = input.primaryStrategy
    ? `${input.primaryStrategy.name}: ${input.primaryStrategy.candidate.electricityReductionPct}% electricity reduction, ${input.primaryStrategy.candidate.transportShiftPct}% commute shift (${formatNumber(input.primaryStrategy.candidate.achievedReductionPct, 2)}% achieved reduction).`
    : 'No feasible combination met the target under current constraints.';

  return {
    reportingPeriod: input.reportingPeriod,
    baselineFootprintKgCo2e: ctx.baselineFootprintKgCo2e,
    targetReductionPct: input.targetReductionPct,
    requiredSavingsKgCo2e: input.requiredSavingsKgCo2e,
    targetFootprintKgCo2e: input.targetFootprintKgCo2e,
    evaluatedCombinations: input.totalEvaluated,
    feasibleCombinations: input.feasibleCount,
    electricityRange,
    transportRange,
    eligibleBuildingsLabel,
    transportModesLabel: `${sourceLabel} → ${constraints.commuteShiftTarget}`,
    methodSummary:
      'EcoPulse evaluated the permitted combinations of electricity and transportation changes and selected the lowest modeled effort strategy that meets your goal.',
    deterministicDisclaimer:
      'Deterministic constrained grid-search mathematical optimization (convex quadratic effort minimization with 1 pp resolution) — NOT machine learning or LLM estimation.',
    boundaries: [
      'Uses only quantified electricity (CO2 as CO2e) and transportation (CO2e) emissions.',
      'Recycling target is maintained as a separate mass-diversion goal; EF010–EF014 remain NOT_ASSIGNED.',
      'Practical transit capacity, trip distance suitability, and adoption rates are not verified by the model.',
      'Modeled effort score is an internal planning heuristic, not monetary cost or verified engineering difficulty.',
    ],
    selectedCandidateSummary,
  };
}
