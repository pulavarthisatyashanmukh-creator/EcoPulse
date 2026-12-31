import type { InterventionCategory, InterventionDefinition } from '@/data/interventionAssumptions';

export type BudgetOptimizationObjective =
  | 'max-carbon'
  | 'max-financial'
  | 'min-cost-target'
  | 'max-waste-diversion';

export interface InterventionSelectionConstraints {
  requiredIds: string[];
  excludedIds: string[];
  categoryFilter: 'all' | InterventionCategory;
}

export interface EvaluatedInterventionStandalone {
  intervention: InterventionDefinition;
  electricitySavedKwh: number;
  electricityEmissionsAvoidedKgCo2: number;
  transportEmissionsAvoidedKgCo2e: number;
  totalQuantifiedSavingsKgCo2e: number;
  grossBillSavingsInr: number;
  netAnnualSavingsInr: number | null;
  wasteDivertedKg: number;
  capitalPerAnnualTonneInr: number | null;
  carbonSavingsPerInr: number;
  simplePaybackYears: number | null;
}

export interface AttributedPortfolioItem extends EvaluatedInterventionStandalone {
  incrementalCarbonSavingsKgCo2e: number;
  incrementalElectricitySavedKwh: number;
  incrementalBillSavingsInr: number;
  incrementalWasteDivertedKg: number;
  selectionReason: string;
}

export interface UnselectedInterventionInfo {
  id: string;
  name: string;
  category: InterventionCategory;
  costInr: number;
  reason: string;
}

export interface PortfolioEvaluation {
  selectedIds: string[];
  selectedMask: number;
  totalCostInr: number;
  remainingBudgetInr: number;
  totalAnnualOperatingCostKnownInr: number;
  hasUnknownOperatingCosts: boolean;

  electricitySavedKwh: number;
  electricityEmissionsAvoidedKgCo2: number;
  transportEmissionsAvoidedKgCo2e: number;
  totalQuantifiedSavingsKgCo2e: number;
  reductionPct: number;
  projectedFootprintKgCo2e: number;

  grossElectricityBillSavingsInr: number;
  netAnnualOperatingSavingsInr: number | null;
  simplePaybackYears: number | null;
  grossPaybackYears: number | null;

  carbonSavingsPerInr: number;
  capitalPerAnnualTonneInr: number | null;

  additionalWasteDivertedKg: number;
  projectedRecyclingRatePct: number;

  attributedItems: AttributedPortfolioItem[];
}

export interface BudgetFrontierPoint {
  budgetInr: number;
  maxSavingsKgCo2e: number;
  maxReductionPct: number;
  selectedCostInr: number;
  selectedCount: number;
}

export interface TargetPlannerBridge {
  targetReductionPct: number | null;
  requiredSavingsKgCo2e: number | null;
  currentBudgetInr: number;
  affordableSavingsKgCo2e: number;
  affordableReductionPct: number;
  minimumRequiredBudgetInr: number | null;
  additionalFundingNeededInr: number;
  remainingCarbonGapKgCo2e: number;
  maxCatalogReductionPct: number;
  status:
    | 'ACHIEVABLE_WITHIN_BUDGET'
    | 'ACHIEVABLE_WITH_EXTRA_FUNDING'
    | 'UNATTAINABLE_BY_CATALOG'
    | 'NO_TARGET_SET';
  message: string;
}

export interface BudgetOptimizationResult {
  objective: BudgetOptimizationObjective;
  availableBudgetInr: number;
  algorithmUsed: string;
  feasible: boolean;
  infeasibilityReason?: string;

  totalPossibleCombinations: number;
  evaluatedCombinations: number;
  budgetFeasibleCombinations: number;
  invalidCombinations: number;

  selectedPortfolio: PortfolioEvaluation | null;
  unselected: UnselectedInterventionInfo[];
  standaloneEfficiencies: EvaluatedInterventionStandalone[];
  frontier: BudgetFrontierPoint[];
  targetBridge: TargetPlannerBridge;
  overlapMethodologyNote: string;
  executionTimeMs: number;
}

export interface SavedBudgetPlan {
  id: string;
  name: string;
  createdAt: string;
  budgetInr: number;
  objective: BudgetOptimizationObjective;
  selectedIds: string[];
  targetReductionPct: number | null;
  datasetVersion: number;
  assumptionsHash: string;
  reportingPeriod: string;
  summary: {
    totalCostInr: number;
    avoidedKgCo2e: number;
    reductionPct: number;
    billSavingsInr: number;
    wasteDivertedKg: number;
  };
  isStale?: boolean;
}
