import type { TargetGapAnalysisResult } from './recommendationTypes';
import type { BudgetOptimizationResult, TargetOptimizationResult } from '@/optimization';

/**
 * Integrates Phase 6 Reverse Carbon Target Planner (activity-based max)
 * and Phase 7 Budget Optimizer (intervention catalog max + affordable portfolio)
 * into a transparent Target Gap Analysis.
 */
export function computeTargetGapAnalysis(input: {
  reportingPeriod: string;
  desiredTargetPct: number;
  targetResult: TargetOptimizationResult;
  budgetResult: BudgetOptimizationResult;
}): TargetGapAnalysisResult {
  const { targetResult, budgetResult } = input;
  const baseline = targetResult.baselineFootprintKgCo2e;
  const desiredPct = Math.max(0, Math.min(100, input.desiredTargetPct));

  if (baseline === null || baseline <= 0 || targetResult.status === 'INSUFFICIENT_DATA') {
    return {
      classification: 'INSUFFICIENT_INFO',
      headline: 'Insufficient information for target gap analysis',
      plainEnglishExplanation:
        'Missing baseline activity records or required emission factors prevent comparing the activity model against the intervention catalog.',
      reportingPeriod: input.reportingPeriod,
      desiredTargetPct: desiredPct,
      baselineFootprintKgCo2e: baseline,
      requiredSavingsKgCo2e: null,
      activityModelMaxPct: null,
      activityModelMaxSavingsKgCo2e: null,
      catalogMaxPct: null,
      catalogMaxSavingsKgCo2e: null,
      budgetAffordablePct: 0,
      budgetAffordableSavingsKgCo2e: 0,
      remainingCatalogCarbonGapKgCo2e: 0,
      remainingCatalogPctPointGap: 0,
      minimumRequiredBudgetInr: null,
      additionalFundingNeededInr: 0,
      suggestedAdditionalMeasures: [
        'Verify all required activity datasets and emission factors are loaded.',
      ],
    };
  }

  const requiredKg = (baseline * desiredPct) / 100;
  const activityMaxPct = targetResult.maxAchievableReductionPct ?? 0;
  const activityMaxKg = targetResult.maxAchievableSavingsKgCo2e ?? 0;
  const catalogMaxPct = budgetResult.targetBridge.maxCatalogReductionPct;
  const catalogMaxKg = (baseline * catalogMaxPct) / 100;
  const affordablePct = budgetResult.targetBridge.affordableReductionPct;
  const affordableKg = budgetResult.targetBridge.affordableSavingsKgCo2e;

  const remainingCatalogKg = Math.max(0, requiredKg - catalogMaxKg);
  const remainingCatalogPp = Math.max(0, desiredPct - catalogMaxPct);

  let classification: TargetGapAnalysisResult['classification'];
  let headline: string;
  let explanation: string;
  let minBudget: number | null = budgetResult.targetBridge.minimumRequiredBudgetInr;
  let addFunding = budgetResult.targetBridge.additionalFundingNeededInr;

  if (targetResult.status === 'CONFLICTING_CONSTRAINTS') {
    classification = 'INCOMPATIBLE_ASSUMPTIONS';
    headline = 'Conflicting planning assumptions prevent comparison';
    explanation =
      'Locked values in the Carbon Target Planner conflict with permitted bounds. Resolve conflicting constraints before comparing with the investment catalog.';
    minBudget = null;
    addFunding = 0;
  } else if (desiredPct > activityMaxPct + 1e-4) {
    classification = 'EXCEEDS_ACTIVITY_MODEL';
    headline = 'Target exceeds current activity-based model';
    explanation = `Requested ${desiredPct.toFixed(1)}% exceeds both the activity-based maximum (${activityMaxPct.toFixed(2)}%) and the intervention catalog maximum (${catalogMaxPct.toFixed(2)}%).`;
    minBudget = null;
    addFunding = 0;
  } else if (budgetResult.targetBridge.status === 'ACHIEVABLE_WITHIN_BUDGET') {
    classification = 'ACHIEVABLE_WITHIN_BUDGET';
    headline = 'Target achievable within current budget';
    explanation = `The active budget (₹${budgetResult.availableBudgetInr.toLocaleString('en-IN')}) can fund a portfolio reaching ${desiredPct.toFixed(1)}% reduction.`;
  } else if (budgetResult.targetBridge.status === 'ACHIEVABLE_WITH_EXTRA_FUNDING') {
    classification = 'ACHIEVABLE_WITH_EXTRA_FUNDING';
    headline = 'Target achievable with additional funding';
    explanation = `The current intervention catalog can meet ${desiredPct.toFixed(1)}%, requiring at least ₹${(minBudget ?? 0).toLocaleString('en-IN')} (+₹${addFunding.toLocaleString('en-IN')} above current budget).`;
  } else {
    classification = 'CATALOG_LIMITATION';
    headline = 'Achievable in activity model, unavailable in current catalog';
    explanation = `The ${desiredPct.toFixed(1)}% target (${requiredKg.toFixed(2)} kg CO2e) is mathematically achievable under the Phase 6 activity model (max ${activityMaxPct.toFixed(2)}%), but the current 14-intervention catalog reaches at most ${catalogMaxPct.toFixed(2)}% (${catalogMaxKg.toFixed(2)} kg CO2e), leaving a gap of ${remainingCatalogKg.toFixed(2)} kg (${remainingCatalogPp.toFixed(2)} pp).`;
    minBudget = null;
    addFunding = 0;
  }

  const suggestedAdditionalMeasures =
    classification === 'CATALOG_LIMITATION' || classification === 'EXCEEDS_ACTIVITY_MODEL'
      ? [
          'Conduct a rooftop solar PV renewable electricity feasibility study.',
          'Perform deeper HVAC & transformer efficiency engineering audits.',
          'Evaluate expanded electric shuttle / public transit corridor agreements.',
          'Collect verified waste treatment data before assigning waste CO2e reductions.',
        ]
      : classification === 'ACHIEVABLE_WITH_EXTRA_FUNDING'
        ? ['Evaluate phased multi-year capital budgeting to close the funding gap.']
        : [];

  return {
    classification,
    headline,
    plainEnglishExplanation: explanation,
    reportingPeriod: input.reportingPeriod,
    desiredTargetPct: desiredPct,
    baselineFootprintKgCo2e: baseline,
    requiredSavingsKgCo2e: requiredKg,
    activityModelMaxPct: activityMaxPct,
    activityModelMaxSavingsKgCo2e: activityMaxKg,
    catalogMaxPct,
    catalogMaxSavingsKgCo2e: catalogMaxKg,
    budgetAffordablePct: affordablePct,
    budgetAffordableSavingsKgCo2e: affordableKg,
    remainingCatalogCarbonGapKgCo2e: remainingCatalogKg,
    remainingCatalogPctPointGap: remainingCatalogPp,
    minimumRequiredBudgetInr: minBudget,
    additionalFundingNeededInr: addFunding,
    suggestedAdditionalMeasures,
  };
}
