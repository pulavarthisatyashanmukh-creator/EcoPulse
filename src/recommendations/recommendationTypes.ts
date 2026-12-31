import type { DomainCategory } from '@/types';

export type RecommendationCategory =
  | 'electricity'
  | 'transportation'
  | 'waste'
  | 'data-quality';

export type RankingGroup =
  | 'quantified-carbon'
  | 'waste-diversion'
  | 'data-improvement'
  | 'operational-investigation';

export type PriorityBand = 'High' | 'Medium' | 'Low' | 'Data Required';

export type ImplementationStage =
  | 'immediate' // 0–30 days
  | 'short-term' // 1–3 months
  | 'medium-term' // 3–6 months
  | 'long-term'; // 6–12 months

export type ActionStatus =
  | 'Suggested'
  | 'Planned'
  | 'In Progress'
  | 'Completed'
  | 'Deferred';

export type CampusDepartment =
  | 'Facilities Management'
  | 'Electrical Maintenance'
  | 'IT and Computer Laboratories'
  | 'Transportation Department'
  | 'Housekeeping and Waste Management'
  | 'Student Affairs'
  | 'Administration and Finance'
  | 'Sustainability Committee';

export const ALL_DEPARTMENTS: readonly CampusDepartment[] = [
  'Facilities Management',
  'Electrical Maintenance',
  'IT and Computer Laboratories',
  'Transportation Department',
  'Housekeeping and Waste Management',
  'Student Affairs',
  'Administration and Finance',
  'Sustainability Committee',
];

export interface PriorityWeights {
  environmentalOpportunity: number;
  investmentEfficiency: number;
  implementationEase: number;
  targetAlignment: number;
}

export const DEFAULT_PRIORITY_WEIGHTS: PriorityWeights = {
  environmentalOpportunity: 0.4,
  investmentEfficiency: 0.25,
  implementationEase: 0.2,
  targetAlignment: 0.15,
};

export interface PriorityScoreBreakdown {
  totalScore: number | null;
  band: PriorityBand;
  environmentalOpportunity: number | null;
  investmentEfficiency: number | null;
  implementationEase: number | null;
  targetAlignment: number | null;
  weightsUsed: PriorityWeights;
  explanation: string;
}

export interface SustainabilityRecommendation {
  id: string;
  title: string;
  category: RecommendationCategory;
  subcategory: string;
  rankingGroup: RankingGroup;
  domain: DomainCategory;
  priority: PriorityBand;
  priorityScore: number | null;
  priorityBreakdown: PriorityScoreBreakdown;

  summary: string;
  problemIdentified: string;
  supportingEvidence: string;
  relevantMeasurements: string[];
  relevantEmissionFactors: string[];
  recommendedAction: string;

  /** Nullable — never silently converted to zero when unavailable. */
  estimatedCostInr: number | null;
  estimatedAnnualCarbonSavingsKgCo2e: number | null;
  estimatedElectricitySavingsKwh: number | null;
  estimatedFinancialSavingsInr: number | null;
  additionalWasteDiversionKg: number | null;

  relevantBuildingId: string | null;
  relevantTransportModeId: string | null;
  relevantWasteCategory: string | null;
  relevantLocationId: string | null;

  suggestedDepartment: CampusDepartment;
  estimatedDuration: string;
  suggestedStage: ImplementationStage;
  dependencies: string[];
  applicableInterventionIds: string[];

  recommendationReason: string;
  calculationBoundary: string;
  dataLimitations: string[];
  assumptionStatus: 'DATA_DRIVEN' | 'ILLUSTRATIVE_ASSUMPTION' | 'DATA_REQUIRED';
  sourceDataset: string;
  datasetVersion: number;
  calculationVersion: string;
}

export interface TrackedAction {
  recommendationId: string;
  title: string;
  category: RecommendationCategory;
  status: ActionStatus;
  department: CampusDepartment;
  stage: ImplementationStage;
  plannedStartDate: string | null;
  targetCompletionDate: string | null;
  notes: string;
  updatedAt: string;
  linkedInterventionIds: string[];
  datasetVersion: number;
  isStale?: boolean;
}

export type TargetGapClassification =
  | 'ACHIEVABLE_WITHIN_BUDGET'
  | 'ACHIEVABLE_WITH_EXTRA_FUNDING'
  | 'CATALOG_LIMITATION'
  | 'EXCEEDS_ACTIVITY_MODEL'
  | 'INSUFFICIENT_INFO'
  | 'INCOMPATIBLE_ASSUMPTIONS';

export interface TargetGapAnalysisResult {
  classification: TargetGapClassification;
  headline: string;
  plainEnglishExplanation: string;
  reportingPeriod: string;
  desiredTargetPct: number;
  baselineFootprintKgCo2e: number | null;
  requiredSavingsKgCo2e: number | null;
  activityModelMaxPct: number | null;
  activityModelMaxSavingsKgCo2e: number | null;
  catalogMaxPct: number | null;
  catalogMaxSavingsKgCo2e: number | null;
  budgetAffordablePct: number;
  budgetAffordableSavingsKgCo2e: number;
  remainingCatalogCarbonGapKgCo2e: number;
  remainingCatalogPctPointGap: number;
  minimumRequiredBudgetInr: number | null;
  additionalFundingNeededInr: number;
  suggestedAdditionalMeasures: string[];
}
