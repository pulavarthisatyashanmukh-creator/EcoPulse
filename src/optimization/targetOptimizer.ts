import {
  buildOptimizationContext,
  evaluateGridCandidates,
} from './candidateGenerator';
import {
  classifyGoalStatus,
  computeRelaxationOptions,
  findBindingConstraints,
} from './feasibilityService';
import { buildOptimizationExplanation } from './optimizationExplanation';
import { selectBestFeasibleCandidate } from './strategyRanker';
import {
  STRATEGY_EFFORT_WEIGHTS,
  type ImplementationPriority,
  type PlanningConstraints,
  type RankedStrategy,
  type TargetOptimizationResult,
} from './optimizationTypes';
import {
  evaluateScenario,
  type QuantifiedFootprintSummary,
} from '@/calculations';
import type { EmissionFactorRegistry } from '@/services/emissionFactorService';
import type { ScenarioInputs } from '@/types';

const STRATEGY_METADATA: Record<
  ImplementationPriority,
  { name: string; explanation: string }
> = {
  balanced: {
    name: 'Balanced Plan',
    explanation: 'Lowest modeled effort distributing reductions evenly (50/50 weights).',
  },
  electricity: {
    name: 'Energy-First Plan',
    explanation: 'Prioritizes building electricity improvements (lower electricity effort penalty: 25/75 weights).',
  },
  mobility: {
    name: 'Mobility-First Plan',
    explanation: 'Prioritizes commuting mode shifts (lower transport effort penalty: 75/25 weights).',
  },
};

function buildScenarioInputsForCandidate(
  electricityReductionPct: number,
  transportShiftPct: number,
  eligibleBuildingIds: string[],
  totalBuildingsCount: number,
  constraints: PlanningConstraints,
  recyclingIncreasePp: number,
): ScenarioInputs {
  return {
    electricityReductionPct,
    electricityTargetBuildingIds:
      eligibleBuildingIds.length === totalBuildingsCount ? [] : [...eligibleBuildingIds],
    recyclingIncreasePct: recyclingIncreasePp,
    greenCommutingShiftPct: transportShiftPct,
    commuteShiftSource: constraints.commuteShiftSource,
    commuteShiftTarget: constraints.commuteShiftTarget,
    customTargetMix: { ...constraints.customTargetMix },
    organicDiversion: {
      enabled: false,
      divertedFromLandfillToCompostKg: 0,
    },
  };
}

/**
 * Main Phase 6 Reverse Carbon Target Planner optimization entrypoint.
 * Pure, deterministic, zero React dependencies, re-verifies final candidates
 * against the existing full Phase 4 `evaluateScenario` engine.
 */
export function runTargetOptimization(
  snapshot: QuantifiedFootprintSummary,
  registry: EmissionFactorRegistry,
  rawTargetReductionPct: number,
  constraints: PlanningConstraints,
  electricityTariffInrPerKwh: number,
  datasetVersion = 1,
): TargetOptimizationResult {
  const targetReductionPct = Math.max(
    0,
    Math.min(100, Number.isFinite(rawTargetReductionPct) ? rawTargetReductionPct : 0),
  );
  const totalBuildingsCount = snapshot.electricity.byBuilding.length;

  const ctx = buildOptimizationContext(
    snapshot,
    registry,
    constraints,
    electricityTariffInrPerKwh,
  );

  // Separate recycling mass objective
  const baseRecyclePct = snapshot.waste.overallRecyclingRatePct;
  const desiredRecyclePct =
    constraints.desiredRecyclingRatePct !== null
      ? Math.max(baseRecyclePct, Math.min(100, constraints.desiredRecyclingRatePct))
      : baseRecyclePct;
  const recyclingIncreasePp = Math.max(0, desiredRecyclePct - baseRecyclePct);
  const projectedRecycledWasteKg =
    snapshot.waste.totalWasteKg > 0
      ? (snapshot.waste.totalWasteKg * desiredRecyclePct) / 100
      : 0;
  const additionalWasteDivertedKg = Math.max(
    0,
    projectedRecycledWasteKg - snapshot.waste.totalRecycledKg,
  );
  const projectedUnrecycledWasteKg = Math.max(
    0,
    snapshot.waste.totalWasteKg - projectedRecycledWasteKg,
  );

  if (
    !ctx.valid ||
    snapshot.totalQuantifiedEmissionsKgCo2eEstimate === null ||
    ctx.baselineFootprintKgCo2e <= 0
  ) {
    const isConflict =
      !ctx.valid &&
      snapshot.totalQuantifiedEmissionsKgCo2eEstimate !== null &&
      ctx.baselineFootprintKgCo2e > 0;
    const status = isConflict ? 'CONFLICTING_CONSTRAINTS' : 'INSUFFICIENT_DATA';
    return {
      datasetVersion,
      reportingPeriod: snapshot.periodLabel,
      isPartialPeriod: snapshot.isPartialPeriod,
      status,
      statusHeadline: isConflict
        ? 'Conflicting planning constraints'
        : 'Insufficient data for optimization',
      statusDetail:
        ctx.invalidReason ??
        'Baseline footprint is zero or missing required emission factors.',
      baselineFootprintKgCo2e: isConflict ? ctx.baselineFootprintKgCo2e : null,
      targetReductionPct,
      requiredSavingsKgCo2e: null,
      targetFootprintKgCo2e: null,
      maxAchievableReductionPct: null,
      maxAchievableSavingsKgCo2e: null,
      remainingGapKgCo2e: 0,
      evaluatedCandidatesCount: 0,
      feasibleCandidatesCount: 0,
      candidates: [],
      bestCandidateOverall: null,
      closestInfeasibleCandidate: null,
      strategies: [],
      primaryStrategy: null,
      duplicateStrategyNote: null,
      bindingConstraints: isConflict ? [ctx.invalidReason ?? 'Invalid constraint bounds'] : [],
      relaxationOptions: [],
      explanation: buildOptimizationExplanation({
        reportingPeriod: snapshot.periodLabel,
        targetReductionPct,
        requiredSavingsKgCo2e: null,
        targetFootprintKgCo2e: null,
        ctx,
        constraints,
        totalEvaluated: 0,
        feasibleCount: 0,
        primaryStrategy: null,
        totalBuildingsCount,
      }),
    };
  }

  const requiredSavingsKgCo2e = (ctx.baselineFootprintKgCo2e * targetReductionPct) / 100;
  const targetFootprintKgCo2e = ctx.baselineFootprintKgCo2e - requiredSavingsKgCo2e;

  const candidates = evaluateGridCandidates(ctx, requiredSavingsKgCo2e);
  const feasibleCandidates = candidates.filter((c) => c.feasible);

  const bestCandidateOverall = candidates.reduce(
    (best, c) => (c.avoidedEmissionsKgCo2e > best.avoidedEmissionsKgCo2e ? c : best),
    candidates[0],
  );
  const maxAchievableSavingsKgCo2e = Math.max(
    0,
    bestCandidateOverall?.avoidedEmissionsKgCo2e ?? 0,
  );
  const maxAchievableReductionPct =
    ctx.baselineFootprintKgCo2e > 0
      ? (maxAchievableSavingsKgCo2e / ctx.baselineFootprintKgCo2e) * 100
      : 0;

  const remainingGapKgCo2e = Math.max(
    0,
    requiredSavingsKgCo2e - maxAchievableSavingsKgCo2e,
  );

  // Build up to three distinct strategies using exact tie-breaking
  const rawStrategies: RankedStrategy[] = [];
  const priorities: ImplementationPriority[] = ['balanced', 'electricity', 'mobility'];

  for (const p of priorities) {
    const picked = selectBestFeasibleCandidate(feasibleCandidates, p);
    if (!picked) continue;

    const scInputs = buildScenarioInputsForCandidate(
      picked.candidate.electricityReductionPct,
      picked.candidate.transportShiftPct,
      ctx.eligibleBuildingIdsResolved,
      totalBuildingsCount,
      constraints,
      recyclingIncreasePp,
    );

    // Cross-verify against the full Phase 4 scenario engine!
    const verified = evaluateScenario(
      snapshot,
      registry,
      scInputs,
      electricityTariffInrPerKwh,
    );
    const diff =
      verified.totalEmissionsAvoidedKgCo2e !== null
        ? Math.abs(
            verified.totalEmissionsAvoidedKgCo2e - picked.candidate.avoidedEmissionsKgCo2e,
          )
        : 0;
    const matches = diff < 1e-4;

    rawStrategies.push({
      id: p,
      name: STRATEGY_METADATA[p].name,
      explanation: STRATEGY_METADATA[p].explanation,
      candidate: picked.candidate,
      preferenceWeightedEffortScore: picked.weightedEffort,
      neutralBalancedEffortScore: picked.candidate.neutralBalancedEffortScore,
      weightsUsed: STRATEGY_EFFORT_WEIGHTS[p],
      eligibleBuildingIds: [...ctx.eligibleBuildingIdsResolved],
      commuteShiftSource: constraints.commuteShiftSource,
      commuteShiftTarget: constraints.commuteShiftTarget,
      customTargetMix: { ...constraints.customTargetMix },
      recyclingIncreasePp,
      projectedRecyclingRatePct: desiredRecyclePct,
      additionalWasteDivertedKg,
      projectedRecycledWasteKg,
      projectedUnrecycledWasteKg,
      matchedPreferences: [p],
      verifiedAgainstScenarioEngine: matches,
      engineMismatchNote: matches
        ? undefined
        : `Cross-check difference of ${diff.toFixed(4)} kg detected vs Scenario Simulator.`,
      limitations: [
        'Lowest modeled effort among evaluated feasible strategies under the selected assumptions (not universally optimal).',
        'Transport capacity, trip distance suitability, and adoption rates are not verified by the model.',
        'Recycling objective is tracked separately as mass diversion (EF010–EF014 NOT_ASSIGNED).',
      ],
      toScenarioInputs: () =>
        buildScenarioInputsForCandidate(
          picked.candidate.electricityReductionPct,
          picked.candidate.transportShiftPct,
          ctx.eligibleBuildingIdsResolved,
          totalBuildingsCount,
          constraints,
          recyclingIncreasePp,
        ),
    });
  }

  // Merge duplicate candidates instead of fabricating artificial differences
  const dedupedStrategies: RankedStrategy[] = [];
  for (const st of rawStrategies) {
    const existing = dedupedStrategies.find(
      (d) =>
        d.candidate.electricityReductionPct === st.candidate.electricityReductionPct &&
        d.candidate.transportShiftPct === st.candidate.transportShiftPct,
    );
    if (existing) {
      existing.matchedPreferences.push(st.id);
    } else {
      dedupedStrategies.push(st);
    }
  }

  const duplicateStrategyNote =
    dedupedStrategies.length < rawStrategies.length && rawStrategies.length > 0
      ? 'Multiple optimization preferences converged on the same optimal feasible candidate under the current constraints; duplicates have been merged honestly.'
      : null;

  const primaryStrategy =
    dedupedStrategies.find((s) =>
      s.matchedPreferences.includes(constraints.priority),
    ) ??
    dedupedStrategies[0] ??
    null;

  const status = classifyGoalStatus({
    hasValidData: true,
    hasConflict: false,
    targetReductionPct,
    maxAchievableReductionPct,
    feasibleCount: feasibleCandidates.length,
    primaryCandidate: primaryStrategy?.candidate ?? null,
  });

  const statusMeta: Record<
    TargetOptimizationResult['status'],
    { headline: string; detail: string }
  > = {
    TARGET_ALREADY_ACHIEVED: {
      headline: 'Target already achieved',
      detail: '0% reduction requested — no operational intervention required.',
    },
    ACHIEVABLE: {
      headline: 'Target achievable',
      detail: 'Multiple feasible intervention combinations meet your target within current constraints.',
    },
    NEAR_LIMITS: {
      headline: 'Target achievable near modeled limits',
      detail: 'Feasible strategy approaches maximum permitted intervention bounds; practical adoption risks are higher.',
    },
    UNACHIEVABLE: {
      headline: 'Target not achievable under current constraints',
      detail: `Requested ${targetReductionPct.toFixed(1)}% exceeds modeled maximum of ${maxAchievableReductionPct.toFixed(2)}%. Review relaxation options below.`,
    },
    INSUFFICIENT_DATA: {
      headline: 'Insufficient data',
      detail: 'Required baseline activity or emission factors are unavailable.',
    },
    CONFLICTING_CONSTRAINTS: {
      headline: 'Conflicting constraints',
      detail: 'Locked values contradict allowed min/max bounds.',
    },
  };

  const bindingConstraints = findBindingConstraints(
    constraints,
    maxAchievableReductionPct,
    targetReductionPct,
    ctx.eligibleBuildingIdsResolved.length,
    totalBuildingsCount,
  );

  const relaxationOptions =
    status === 'UNACHIEVABLE' || status === 'NEAR_LIMITS'
      ? computeRelaxationOptions(
          snapshot,
          registry,
          constraints,
          electricityTariffInrPerKwh,
          maxAchievableSavingsKgCo2e,
        )
      : [];

  return {
    datasetVersion,
    reportingPeriod: snapshot.periodLabel,
    isPartialPeriod: snapshot.isPartialPeriod,
    status,
    statusHeadline: statusMeta[status].headline,
    statusDetail: statusMeta[status].detail,
    baselineFootprintKgCo2e: ctx.baselineFootprintKgCo2e,
    targetReductionPct,
    requiredSavingsKgCo2e,
    targetFootprintKgCo2e,
    maxAchievableReductionPct,
    maxAchievableSavingsKgCo2e,
    remainingGapKgCo2e,
    evaluatedCandidatesCount: candidates.length,
    feasibleCandidatesCount: feasibleCandidates.length,
    candidates,
    bestCandidateOverall,
    closestInfeasibleCandidate: feasibleCandidates.length === 0 ? bestCandidateOverall : null,
    strategies: dedupedStrategies,
    primaryStrategy,
    duplicateStrategyNote,
    bindingConstraints,
    relaxationOptions,
    explanation: buildOptimizationExplanation({
      reportingPeriod: snapshot.periodLabel,
      targetReductionPct,
      requiredSavingsKgCo2e,
      targetFootprintKgCo2e,
      ctx,
      constraints,
      totalEvaluated: candidates.length,
      feasibleCount: feasibleCandidates.length,
      primaryStrategy,
      totalBuildingsCount,
    }),
  };
}
