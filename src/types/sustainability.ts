export type ModuleId =
  | 'overview'
  | 'campus-data'
  | 'environmental-analytics'
  | 'scenario-simulator'
  | 'carbon-target-planner'
  | 'budget-optimizer'
  | 'smart-recommendations'
  | 'assumptions-reports';

export interface NavigationModule {
  id: ModuleId;
  label: string;
  shortLabel: string;
  description: string;
  phase: 'Phase 1' | 'Phase 2' | 'Phase 3' | 'Phase 4';
  iconName:
    | 'LayoutDashboard'
    | 'Database'
    | 'BarChart3'
    | 'SlidersHorizontal'
    | 'Target'
    | 'Wallet'
    | 'Lightbulb'
    | 'FileText';
}

export type ThemeMode = 'light' | 'dark';

export type DataStatus = 'SYNTHETIC_DEMONSTRATION' | 'CUSTOM_UPLOAD';

export type ViewState = 'ready' | 'loading' | 'empty' | 'error';

export type DomainCategory = 'electricity' | 'transportation' | 'recycling' | 'overall';

export type DatasetKey = 'electricity' | 'transportation' | 'waste' | 'emissionFactors';

export type FactorClassification =
  | 'DATASET_REFERENCE'
  | 'PROVISIONAL_REFERENCE'
  | 'MODELLING_ASSUMPTION'
  | 'NOT_ASSIGNED'
  | 'USER_OVERRIDE';

export interface CampusOption {
  id: string;
  name: string;
  location: string;
  isDefault?: boolean;
  available: boolean;
}

export interface EmissionFactorRecord {
  factorId: string;
  category: 'Electricity' | 'Transportation' | 'Waste';
  applicableItem: string;
  rawFactorValue: string;
  factorValue: number | null;
  factorUnit: string;
  calculationFormula: string;
  scopeBoundary: string;
  sourceName: string;
  sourceYear: string;
  sourceUrl: string;
  usageNote: string;
  classification: FactorClassification;
  status: 'ASSIGNED' | 'NOT_ASSIGNED';
  isUserOverride?: boolean;
}

export interface ElectricityRecord {
  date: string;
  year: number;
  monthNumber: number;
  monthName: string;
  dayOfWeek: string;
  isWeekend: boolean;
  buildingId: string;
  buildingName: string;
  buildingType: string;
  electricityConsumptionKwh: number;
  estimatedDailyOccupancy: number;
  dataStatus: string;
}

export interface TransportationRecord {
  date: string;
  year: number;
  monthNumber: number;
  monthName: string;
  dayOfWeek: string;
  isWeekend: boolean;
  isIllustrativeHoliday: boolean;
  modeId: string;
  transportMode: string;
  modeCategory: string;
  studentsEnrolledInMode: number;
  dailyStudentCommuters: number;
  averageOneWayDistanceKm: number;
  journeysPerStudentPerDay: number;
  averageVehicleOccupancy: number;
  dailyPassengerKm: number;
  dataStatus: string;
}

export interface WasteRecord {
  date: string;
  year: number;
  monthNumber: number;
  monthName: string;
  dayOfWeek: string;
  isWeekend: boolean;
  isIllustrativeHoliday: boolean;
  locationId: string;
  campusLocation: string;
  wasteCategory: string;
  totalWasteKg: number;
  recycledWasteKg: number;
  unrecycledWasteKg: number;
  recyclingRatePercent: number;
  dataStatus: string;
}

export type WasteRecyclingRecord = WasteRecord;

export interface ValidationIssue {
  dataset: DatasetKey;
  severity: 'error' | 'warning' | 'info';
  code: string;
  message: string;
  rowNumber?: number;
  recordKey?: string;
}

export interface DatasetQualitySummary {
  dataset: DatasetKey;
  fileName: string;
  totalRowsLoaded: number;
  validRecords: number;
  invalidRecords: number;
  missingValues: number;
  duplicateRecords: number;
  missingDates: string[];
  minDate: string | null;
  maxDate: string | null;
  negativeValueCount: number;
  zeroDenominatorCount: number;
  warnings: string[];
  issues: ValidationIssue[];
}

export interface DataQualityReport {
  generatedAt: string;
  overallStatus: 'VALID' | 'WARNINGS' | 'ERRORS';
  datasets: Record<DatasetKey, DatasetQualitySummary>;
  totalRecordsLoaded: number;
  totalValidRecords: number;
  totalInvalidRecords: number;
  totalMissingValues: number;
  totalDuplicateRecords: number;
  invalidFactorUnits: string[];
  unassignedEmissionFactors: string[];
  unsupportedCalculations: string[];
  coverageWarnings: string[];
  validatedEnrolledPopulation: number | null;
  populationConsistentAcrossDates: boolean;
  populationValuesObserved: number[];
  hasLeadingBlankLineInFactors: boolean;
}

export interface LoadedDatasetBundle {
  electricity: ElectricityRecord[];
  transportation: TransportationRecord[];
  waste: WasteRecord[];
  emissionFactors: EmissionFactorRecord[];
  qualityReport: DataQualityReport;
}

export type DayTypeFilter = 'all' | 'weekday' | 'weekend';

export interface DashboardFilterState {
  year: number;
  month: number | null;
  quarter: 1 | 2 | 3 | 4 | null;
  startDate: string | null;
  endDate: string | null;
  dayType: DayTypeFilter;
  buildingId: string | null;
  buildingType: string | null;
  modeId: string | null;
  wasteCategory: string | null;
  locationId: string | null;
}

export type CommuteShiftSource = 'both' | 'M04' | 'M03';
export type CommuteShiftTarget = 'M01' | 'M02' | 'M05' | 'M06' | 'custom';

export interface CustomCommuteTargetMix {
  collegeBusPct: number;
  publicBusPct: number;
  bicyclePct: number;
  walkingPct: number;
}

export interface OrganicDiversionScenario {
  enabled: boolean;
  /** Explicit kg of organic waste diverted from landfill (EF009) to composting (EF008). */
  divertedFromLandfillToCompostKg: number;
}

export interface ScenarioInputs {
  electricityReductionPct: number;
  /** Empty array means apply reduction to all buildings. */
  electricityTargetBuildingIds: string[];
  recyclingIncreasePct: number;
  greenCommutingShiftPct: number;
  commuteShiftSource: CommuteShiftSource;
  commuteShiftTarget: CommuteShiftTarget;
  customTargetMix: CustomCommuteTargetMix;
  organicDiversion: OrganicDiversionScenario;
}

export type ScenarioPresetId =
  | 'baseline'
  | 'conservative'
  | 'balanced'
  | 'aggressive'
  | 'custom';

export interface SavedScenario {
  id: string;
  name: string;
  createdAt: string;
  presetId: ScenarioPresetId;
  datasetVersion: number;
  assumptionsHash: string;
  isStale?: boolean;
  inputs: ScenarioInputs;
  electricityTariffInrPerKwh: number;
  summary: {
    baselineEmissionsKgCo2e: number | null;
    projectedEmissionsKgCo2e: number | null;
    avoidedEmissionsKgCo2e: number | null;
    reductionPct: number | null;
    electricitySavedKwh: number;
    financialSavingsInr: number;
    projectedRecyclingRatePct: number;
    projectedEcoScore: number | null;
  };
}

export interface OrganicTreatmentAssumption {
  enabled: boolean;
  compostedOrganicKg: number;
  landfilledOrganicKg: number;
}

export interface EcoScoreConfig {
  weights: {
    electricity: number;
    transportation: number;
    recycling: number;
  };
  benchmarks: {
    electricityIntensityTargetKwhPerPersonDay: number;
    electricityIntensityCeilingKwhPerPersonDay: number;
    greenCommuteShareTargetPct: number;
    recyclingRateTargetPct: number;
  };
}

export interface KpiCardItem {
  id: string;
  label: string;
  value: string;
  unit?: string;
  subtitle: string;
  domain: DomainCategory;
  status: 'preview' | 'pending' | 'calculated';
  deltaLabel?: string;
  badgeText?: string;
  disclosure?: string;
}

export interface ScenarioComparisonRow {
  id: string;
  metric: string;
  unit: string;
  domain: DomainCategory;
  baselineLabel: string;
  proposedLabel: string;
  deltaLabel?: string;
  status: 'calculated' | 'unavailable' | 'assumption';
  note: string;
}

export interface InsightItem {
  id: string;
  title: string;
  category: DomainCategory;
  severity: 'info' | 'opportunity' | 'caution';
  summary: string;
  tag: string;
}

export interface EcoScoreResult {
  score: number | null;
  rating: string;
  status: 'pending' | 'calculated';
  isInternalIndicator: true;
  note: string;
  dimensions: {
    id: DomainCategory;
    label: string;
    weightPct: number;
    status: 'pending' | 'calculated';
    score: number | null;
    metricSummary?: string;
  }[];
}

export interface HotspotItem {
  id: string;
  title: string;
  domain: DomainCategory;
  measuredValue: number | null;
  measurementUnit: string;
  contributionPct: number | null;
  supportingEvidence: string;
  recommendedInvestigation: string;
  relevantDataset: string;
  calculationMethodology: string;
}
