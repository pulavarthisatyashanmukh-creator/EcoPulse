import {
  buildBudgetAggregates,
  evaluateInterventionPortfolio,
  evaluateStandaloneIntervention,
} from './interventionEvaluator';
import type {
  BudgetFrontierPoint,
  BudgetOptimizationObjective,
  BudgetOptimizationResult,
  InterventionSelectionConstraints,
  PortfolioEvaluation,
  TargetPlannerBridge,
  UnselectedInterventionInfo,
} from './budgetTypes';
import type { QuantifiedFootprintSummary } from '@/calculations';
import type { InterventionDefinition } from '@/data/interventionAssumptions';
import type { EmissionFactorRegistry } from '@/services/emissionFactorService';

const DEFAULT_FRONTIER_BUDGETS = [
  0, 50000, 100000, 150000, 200000, 300000, 400000, 500000, 750000, 1000000,
];

function isValidSubset(
  subset: InterventionDefinition[],
  selectedIdSet: Set<string>,
  constraints: InterventionSelectionConstraints,
): { ok: boolean; reason?: string } {
  // Required interventions
  for (const reqId of constraints.requiredIds) {
    if (!selectedIdSet.has(reqId)) return { ok: false, reason: 'Missing required intervention' };
  }
  // Excluded & dependencies & incompatibilities
  for (const item of subset) {
    if (constraints.excludedIds.includes(item.id)) {
      return { ok: false, reason: 'Excluded by user' };
    }
    for (const dep of item.dependencies) {
      if (!selectedIdSet.has(dep)) return { ok: false, reason: `Requires ${dep}` };
    }
    for (const inc of item.incompatibleWith) {
      if (selectedIdSet.has(inc)) return { ok: false, reason: `Conflicts with ${inc}` };
    }
  }
  return { ok: true };
}

function isBetterPortfolio(
  candidate: PortfolioEvaluation,
  best: PortfolioEvaluation | null,
  objective: BudgetOptimizationObjective,
): boolean {
  if (!best) return true;
  const eps = 1e-6;

  switch (objective) {
    case 'max-carbon': {
      if (candidate.totalQuantifiedSavingsKgCo2e > best.totalQuantifiedSavingsKgCo2e + eps) return true;
      if (Math.abs(candidate.totalQuantifiedSavingsKgCo2e - best.totalQuantifiedSavingsKgCo2e) <= eps) {
        if (candidate.totalCostInr < best.totalCostInr) return true;
        if (candidate.totalCostInr === best.totalCostInr) {
          const cNet = candidate.netAnnualOperatingSavingsInr ?? -Infinity;
          const bNet = best.netAnnualOperatingSavingsInr ?? -Infinity;
          if (cNet > bNet + eps) return true;
          if (Math.abs(cNet - bNet) <= eps && candidate.selectedIds.length < best.selectedIds.length) {
            return true;
          }
        }
      }
      return false;
    }
    case 'max-financial': {
      const cFin = candidate.grossElectricityBillSavingsInr;
      const bFin = best.grossElectricityBillSavingsInr;
      if (cFin > bFin + eps) return true;
      if (Math.abs(cFin - bFin) <= eps) {
        if (candidate.totalCostInr < best.totalCostInr) return true;
        if (
          candidate.totalCostInr === best.totalCostInr &&
          candidate.totalQuantifiedSavingsKgCo2e > best.totalQuantifiedSavingsKgCo2e + eps
        ) {
          return true;
        }
      }
      return false;
    }
    case 'max-waste-diversion': {
      if (candidate.additionalWasteDivertedKg > best.additionalWasteDivertedKg + eps) return true;
      if (Math.abs(candidate.additionalWasteDivertedKg - best.additionalWasteDivertedKg) <= eps) {
        return candidate.totalCostInr < best.totalCostInr;
      }
      return false;
    }
    case 'min-cost-target': {
      if (candidate.totalCostInr < best.totalCostInr) return true;
      if (
        candidate.totalCostInr === best.totalCostInr &&
        candidate.totalQuantifiedSavingsKgCo2e > best.totalQuantifiedSavingsKgCo2e + eps
      ) {
        return true;
      }
      return false;
    }
  }
}

/**
 * Exact constrained subset enumeration (up to 14 interventions = 2^14 = 16,384 subsets).
 * Never uses greedy value-per-cost heuristics as final answer.
 */
export function runBudgetOptimization(input: {
  snapshot: QuantifiedFootprintSummary;
  registry: EmissionFactorRegistry;
  catalog: readonly InterventionDefinition[];
  availableBudgetInr: number;
  objective: BudgetOptimizationObjective;
  constraints: InterventionSelectionConstraints;
  tariffInrPerKwh: number;
  targetReductionPct?: number | null;
}): BudgetOptimizationResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const budget = Math.max(0, Math.round(Number.isFinite(input.availableBudgetInr) ? input.availableBudgetInr : 0));
  const agg = buildBudgetAggregates(input.snapshot, input.tariffInrPerKwh);

  // Filter catalog safely (max 14 items for exact 2^14 enumeration)
  const pool =
    input.constraints.categoryFilter === 'all'
      ? input.catalog.slice(0, 14)
      : input.catalog
          .filter((item) => item.category === input.constraints.categoryFilter)
          .slice(0, 14);

  const n = pool.length;
  const totalPossibleCombinations = 1 << n;
  let evaluatedCombinations = 0;
  let budgetFeasibleCombinations = 0;
  let invalidCombinations = 0;

  const targetPct =
    input.targetReductionPct !== undefined &&
    input.targetReductionPct !== null &&
    Number.isFinite(input.targetReductionPct) &&
    input.targetReductionPct > 0
      ? Math.min(100, input.targetReductionPct)
      : null;
  const requiredSavingsKg =
    targetPct !== null ? (agg.baselineFootprintKgCo2e * targetPct) / 100 : null;

  // Check if mandatory required items alone exceed budget (except in min-cost-target)
  const requiredCost = pool
    .filter((item) => input.constraints.requiredIds.includes(item.id))
    .reduce((acc, item) => acc + Math.round(item.implementationCostInr), 0);

  let bestPortfolio: PortfolioEvaluation | null = null;
  let bestTargetAnyBudget: PortfolioEvaluation | null = null;
  let bestGlobalMaxSavings = 0;

  // Pre-track best savings at each frontier budget in the SAME single pass!
  const frontierMax = new Array<number>(DEFAULT_FRONTIER_BUDGETS.length).fill(0);
  const frontierCost = new Array<number>(DEFAULT_FRONTIER_BUDGETS.length).fill(0);
  const frontierCount = new Array<number>(DEFAULT_FRONTIER_BUDGETS.length).fill(0);

  // Precompute standalone efficiencies
  const standaloneEfficiencies = pool
    .map((item) => evaluateStandaloneIntervention(item, agg, input.registry))
    .sort((a, b) => b.carbonSavingsPerInr - a.carbonSavingsPerInr);

  // Exact enumeration over all 2^n subsets
  for (let mask = 0; mask < totalPossibleCombinations; mask++) {
    evaluatedCombinations++;
    const subset: InterventionDefinition[] = [];
    const idSet = new Set<string>();
    let subsetCost = 0;

    for (let i = 0; i < n; i++) {
      if ((mask & (1 << i)) !== 0) {
        const item = pool[i];
        subset.push(item);
        idSet.add(item.id);
        subsetCost += Math.round(item.implementationCostInr);
      }
    }

    const validCheck = isValidSubset(subset, idSet, input.constraints);
    if (!validCheck.ok) {
      invalidCombinations++;
      continue;
    }

    const evaluated = evaluateInterventionPortfolio(
      subset,
      agg,
      input.registry,
      budget,
      false,
    );

    if (evaluated.totalQuantifiedSavingsKgCo2e > bestGlobalMaxSavings) {
      bestGlobalMaxSavings = evaluated.totalQuantifiedSavingsKgCo2e;
    }

    // Update monotonic budget frontier
    for (let f = 0; f < DEFAULT_FRONTIER_BUDGETS.length; f++) {
      if (subsetCost <= DEFAULT_FRONTIER_BUDGETS[f]) {
        if (
          evaluated.totalQuantifiedSavingsKgCo2e > frontierMax[f] + 1e-6 ||
          (Math.abs(evaluated.totalQuantifiedSavingsKgCo2e - frontierMax[f]) <= 1e-6 &&
            subsetCost < frontierCost[f])
        ) {
          frontierMax[f] = evaluated.totalQuantifiedSavingsKgCo2e;
          frontierCost[f] = subsetCost;
          frontierCount[f] = subset.length;
        }
      }
    }

    // Track minimum-cost portfolio achieving target across ALL budgets
    if (
      requiredSavingsKg !== null &&
      evaluated.totalQuantifiedSavingsKgCo2e >= requiredSavingsKg - 1e-6
    ) {
      if (isBetterPortfolio(evaluated, bestTargetAnyBudget, 'min-cost-target')) {
        bestTargetAnyBudget = evaluated;
      }
    }

    // Enforce active budget
    if (subsetCost > budget) continue;
    budgetFeasibleCombinations++;

    if (input.objective === 'min-cost-target') {
      if (
        requiredSavingsKg !== null &&
        evaluated.totalQuantifiedSavingsKgCo2e >= requiredSavingsKg - 1e-6
      ) {
        if (isBetterPortfolio(evaluated, bestPortfolio, 'min-cost-target')) {
          bestPortfolio = evaluated;
        }
      }
    } else {
      if (isBetterPortfolio(evaluated, bestPortfolio, input.objective)) {
        bestPortfolio = evaluated;
      }
    }
  }

  // Re-evaluate winning portfolio with full attributed incremental breakdown
  let finalPortfolio: PortfolioEvaluation | null = null;
  if (bestPortfolio) {
    const selectedDefs = pool.filter((item) =>
      bestPortfolio!.selectedIds.includes(item.id),
    );
    finalPortfolio = evaluateInterventionPortfolio(
      selectedDefs,
      agg,
      input.registry,
      budget,
      true,
    );
  }

  // Determine infeasibility reasons honestly
  let feasible = true;
  let infeasibilityReason: string | undefined;
  if (input.objective !== 'min-cost-target' && requiredCost > budget) {
    feasible = false;
    finalPortfolio = null;
    infeasibilityReason = `Required intervention(s) cost ₹${requiredCost.toLocaleString('en-IN')}, exceeding available budget of ₹${budget.toLocaleString('en-IN')}.`;
  } else if (input.objective === 'min-cost-target' && targetPct !== null && !bestPortfolio) {
    feasible = false;
    infeasibilityReason = bestTargetAnyBudget
      ? `Target ${targetPct}% requires at least ₹${bestTargetAnyBudget.totalCostInr.toLocaleString('en-IN')} (short by ₹${(bestTargetAnyBudget.totalCostInr - budget).toLocaleString('en-IN')}).`
      : `Target ${targetPct}% cannot be achieved with the current intervention catalog.`;
  }

  const selectedSet = new Set(finalPortfolio?.selectedIds ?? []);
  const unselected: UnselectedInterventionInfo[] = pool
    .filter((item) => !selectedSet.has(item.id))
    .map((item) => {
      let reason = 'Lower objective benefit than the selected combination.';
      if (input.constraints.excludedIds.includes(item.id)) {
        reason = 'Excluded by user.';
      } else if (item.implementationCostInr > budget) {
        reason = 'Exceeds available budget.';
      } else if (
        finalPortfolio &&
        item.implementationCostInr > finalPortfolio.remainingBudgetInr
      ) {
        reason = 'Insufficient remaining budget alongside higher-impact selections.';
      } else if (
        item.category === 'waste' &&
        input.objective === 'max-carbon'
      ) {
        reason = 'Waste CO2e unquantified (EF010–EF014 NOT_ASSIGNED); excluded from carbon ranking.';
      } else if (
        item.category === 'transportation' &&
        input.objective === 'max-financial'
      ) {
        reason = 'No verified campus financial savings assumed for transportation.';
      }
      return {
        id: item.id,
        name: item.name,
        category: item.category,
        costInr: item.implementationCostInr,
        reason,
      };
    });

  // Build monotonic frontier
  const frontier: BudgetFrontierPoint[] = DEFAULT_FRONTIER_BUDGETS.map((b, i) => ({
    budgetInr: b,
    maxSavingsKgCo2e: frontierMax[i],
    maxReductionPct:
      agg.baselineFootprintKgCo2e > 0
        ? (frontierMax[i] / agg.baselineFootprintKgCo2e) * 100
        : 0,
    selectedCostInr: frontierCost[i],
    selectedCount: frontierCount[i],
  }));

  // Phase 6 Target Planner bridge
  const affordableSavingsKg = finalPortfolio?.totalQuantifiedSavingsKgCo2e ?? 0;
  const affordableReductionPct = finalPortfolio?.reductionPct ?? 0;
  const maxCatalogReductionPct =
    agg.baselineFootprintKgCo2e > 0
      ? (bestGlobalMaxSavings / agg.baselineFootprintKgCo2e) * 100
      : 0;

  let targetBridge: TargetPlannerBridge;
  if (targetPct === null || requiredSavingsKg === null) {
    targetBridge = {
      targetReductionPct: null,
      requiredSavingsKgCo2e: null,
      currentBudgetInr: budget,
      affordableSavingsKgCo2e: affordableSavingsKg,
      affordableReductionPct,
      minimumRequiredBudgetInr: null,
      additionalFundingNeededInr: 0,
      remainingCarbonGapKgCo2e: 0,
      maxCatalogReductionPct,
      status: 'NO_TARGET_SET',
      message: 'Import a target from the Carbon Target Planner or choose Minimum Cost objective.',
    };
  } else if (bestTargetAnyBudget && bestTargetAnyBudget.totalCostInr <= budget) {
    targetBridge = {
      targetReductionPct: targetPct,
      requiredSavingsKgCo2e: requiredSavingsKg,
      currentBudgetInr: budget,
      affordableSavingsKgCo2e: affordableSavingsKg,
      affordableReductionPct,
      minimumRequiredBudgetInr: bestTargetAnyBudget.totalCostInr,
      additionalFundingNeededInr: 0,
      remainingCarbonGapKgCo2e: 0,
      maxCatalogReductionPct,
      status: 'ACHIEVABLE_WITHIN_BUDGET',
      message: `Target ${targetPct}% is achievable within budget (minimum required: ₹${bestTargetAnyBudget.totalCostInr.toLocaleString('en-IN')}).`,
    };
  } else if (bestTargetAnyBudget) {
    const gapInr = bestTargetAnyBudget.totalCostInr - budget;
    targetBridge = {
      targetReductionPct: targetPct,
      requiredSavingsKgCo2e: requiredSavingsKg,
      currentBudgetInr: budget,
      affordableSavingsKgCo2e: affordableSavingsKg,
      affordableReductionPct,
      minimumRequiredBudgetInr: bestTargetAnyBudget.totalCostInr,
      additionalFundingNeededInr: gapInr,
      remainingCarbonGapKgCo2e: Math.max(0, requiredSavingsKg - affordableSavingsKg),
      maxCatalogReductionPct,
      status: 'ACHIEVABLE_WITH_EXTRA_FUNDING',
      message: `Requires ₹${bestTargetAnyBudget.totalCostInr.toLocaleString('en-IN')} minimum (${`+₹${gapInr.toLocaleString('en-IN')}`} additional funding needed).`,
    };
  } else {
    targetBridge = {
      targetReductionPct: targetPct,
      requiredSavingsKgCo2e: requiredSavingsKg,
      currentBudgetInr: budget,
      affordableSavingsKgCo2e: affordableSavingsKg,
      affordableReductionPct,
      minimumRequiredBudgetInr: null,
      additionalFundingNeededInr: 0,
      remainingCarbonGapKgCo2e: Math.max(0, requiredSavingsKg - affordableSavingsKg),
      maxCatalogReductionPct,
      status: 'UNATTAINABLE_BY_CATALOG',
      message: `Catalog maximum is ${maxCatalogReductionPct.toFixed(2)}% — cannot reach ${targetPct}% using listed interventions alone.`,
    };
  }

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    objective: input.objective,
    availableBudgetInr: budget,
    algorithmUsed: `Exact constrained subset enumeration (2^${n} = ${totalPossibleCombinations.toLocaleString('en-IN')} subsets; supports catalog up to 14 interventions)`,
    feasible,
    infeasibilityReason,
    totalPossibleCombinations,
    evaluatedCombinations,
    budgetFeasibleCombinations,
    invalidCombinations,
    selectedPortfolio: finalPortfolio,
    unselected,
    standaloneEfficiencies,
    frontier,
    targetBridge,
    overlapMethodologyNote:
      'Overlapping electricity and waste interventions apply deterministic sequential residual reductions (e.g., 1000 × 0.80 × 0.90 = 720 kWh, 280 kWh saved). Transportation shifts track remaining original source passenger-km so no trip is shifted twice.',
    executionTimeMs: Math.max(0, t1 - t0),
  };
}
