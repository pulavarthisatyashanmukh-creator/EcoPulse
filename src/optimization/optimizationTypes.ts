import type {
  CommuteShiftSource,
  CommuteShiftTarget,
  CustomCommuteTargetMix,
  ScenarioInputs,
} from '@/types';

export type ImplementationPriority = 'balanced' | 'electricity' | 'mobility';

export type TargetGoalStatus =
  | 'TARGET_ALREADY_ACHIEVED'
  | 'ACHIEVABLE'
  | 'NEAR_LIMITS'
  | 'UNACHIEVABLE'
  | 'INSUFFICIENT_DATA'
  | 'CONFLICTING_CONSTRAINTS';

export interface EffortWeights {
  electricity: number;
  transportation: number;
}

export const REFERENCE_MAX_ELECTRICITY_PCT = 50;
export const REFERENCE_MAX_TRANSPORT_PCT = 60;

export const STRATEGY_EFFORT_WEIGHTS: Record<ImplementationPriority, EffortWeights> = {
  balanced: { electricity: 0.5, transportation: 0.5 },
  electricity: { electricity: 0.25, transportation: 0.75 },
  mobility: { electricity: 0.75, transportation: 0.25 },
};

export interface PlanningConstraints {
  maxElectricityReductionPct: number;
  electricityLocked: boolean;
  lockedElectricityReductionPct: number;
  /** Empty array means all buildings are eligible. */
  eligibleBuildingIds: string[];
  excludedBuildingIds: string[];

  maxTransportShiftPct: number;
  transportLocked: boolean;
  lockedTransportShiftPct: number;
  commuteShiftSource: CommuteShiftSource;
  commuteShiftTarget: CommuteShiftTarget;
  customTargetMix: CustomCommuteTargetMix;

  /** Separate non-carbon waste diversion objective (never counted toward CO2e unless verified factors exist). */
  desiredRecyclingRatePct: number | null;
  priority: ImplementationPriority;
}

export const DEFAULT_PLANNING_CONSTRAINTS: PlanningConstraints = {
  maxElectricityReductionPct: 50,
  electricityLocked: false,
  lockedElectricityReductionPct: 0,
  eligibleBuildingIds: [],
  excludedBuildingIds: [],
  maxTransportShiftPct: 60,
  transportLocked: false,
  lockedTransportShiftPct: 0,
  commuteShiftSource: 'both',
  commuteShiftTarget: 'M01', // Visible default shared bus destination (not silently assuming bicycle/walking)
  customTargetMix: {
    collegeBusPct: 35,
    publicBusPct: 25,
    bicyclePct: 25,
    walkingPct: 15,
  },
  desiredRecyclingRatePct: null,
  priority: 'balanced',
};

export interface EvaluatedCandidate {
  electricityReductionPct: number;
  transportShiftPct: number;
  electricitySavedKwh: number;
  electricityEmissionsAvoidedKgCo2: number;
  transportEmissionsAvoidedKgCo2e: number;
  projectedElectricityEmissionsKgCo2: number;
  projectedTransportEmissionsKgCo2e: number;
  projectedFootprintKgCo2e: number;
  avoidedEmissionsKgCo2e: number;
  achievedReductionPct: number;
  estimatedBillSavingsInr: number;
  feasible: boolean;
  gapOrOvershootKgCo2e: number;
  normalizedElectricityEffort: number;
  normalizedTransportEffort: number;
  neutralBalancedEffortScore: number;
  maxNormalizedIntervention: number;
}

export interface RankedStrategy {
  id: ImplementationPriority;
  name: string;
  explanation: string;
  candidate: EvaluatedCandidate;
  preferenceWeightedEffortScore: number;
  neutralBalancedEffortScore: number;
  weightsUsed: EffortWeights;
  eligibleBuildingIds: string[];
  commuteShiftSource: CommuteShiftSource;
  commuteShiftTarget: CommuteShiftTarget;
  customTargetMix: CustomCommuteTargetMix;
  recyclingIncreasePp: number;
  projectedRecyclingRatePct: number;
  additionalWasteDivertedKg: number;
  projectedRecycledWasteKg: number;
  projectedUnrecycledWasteKg: number;
  matchedPreferences: ImplementationPriority[];
  verifiedAgainstScenarioEngine: boolean;
  engineMismatchNote?: string;
  limitations: string[];
  toScenarioInputs: () => ScenarioInputs;
}

export interface ConstraintRelaxationOption {
  id: string;
  label: string;
  additionalSavingsKgCo2e: number;
  newMaxReductionPct: number;
  detail: string;
}

export interface OptimizationExplanation {
  reportingPeriod: string;
  baselineFootprintKgCo2e: number | null;
  targetReductionPct: number;
  requiredSavingsKgCo2e: number | null;
  targetFootprintKgCo2e: number | null;
  evaluatedCombinations: number;
  feasibleCombinations: number;
  electricityRange: string;
  transportRange: string;
  eligibleBuildingsLabel: string;
  transportModesLabel: string;
  methodSummary: string;
  deterministicDisclaimer: string;
  boundaries: string[];
  selectedCandidateSummary: string;
}

export interface TargetOptimizationResult {
  datasetVersion: number;
  reportingPeriod: string;
  isPartialPeriod: boolean;
  status: TargetGoalStatus;
  statusHeadline: string;
  statusDetail: string;

  baselineFootprintKgCo2e: number | null;
  targetReductionPct: number;
  requiredSavingsKgCo2e: number | null;
  targetFootprintKgCo2e: number | null;

  maxAchievableReductionPct: number | null;
  maxAchievableSavingsKgCo2e: number | null;
  remainingGapKgCo2e: number;

  evaluatedCandidatesCount: number;
  feasibleCandidatesCount: number;
  /** Compact matrix sample for the interactive 2D Strategy Map. */
  candidates: EvaluatedCandidate[];
  bestCandidateOverall: EvaluatedCandidate | null;
  closestInfeasibleCandidate: EvaluatedCandidate | null;

  strategies: RankedStrategy[];
  primaryStrategy: RankedStrategy | null;
  duplicateStrategyNote: string | null;

  bindingConstraints: string[];
  relaxationOptions: ConstraintRelaxationOption[];
  explanation: OptimizationExplanation;
}

export interface SavedOptimizationPlan {
  id: string;
  name: string;
  createdAt: string;
  reportingPeriod: string;
  datasetVersion: number;
  assumptionsHash: string;
  targetReductionPct: number;
  strategyName: string;
  strategyId: ImplementationPriority;
  constraints: PlanningConstraints;
  achievedReductionPct: number;
  projectedFootprintKgCo2e: number;
  avoidedEmissionsKgCo2e: number;
  isStale?: boolean;
}
