import { create } from 'zustand';
import {
  DEFAULT_ECOSCORE_CONFIG,
  DEFAULT_ELECTRICITY_TARIFF_INR,
  DEFAULT_FILTERS,
  DEFAULT_SCENARIO_INPUTS,
  SCENARIO_PRESETS,
} from '@/calculations';
import {
  DEFAULT_PRIORITY_WEIGHTS,
  type PriorityWeights,
  type TrackedAction,
} from '@/recommendations';
import {
  DEFAULT_PLANNING_CONSTRAINTS,
  type BudgetOptimizationObjective,
  type InterventionSelectionConstraints,
  type PlanningConstraints,
  type SavedBudgetPlan,
  type SavedOptimizationPlan,
} from '@/optimization';
import type { InterventionDefinition } from '@/data/interventionAssumptions';
import { CAMPUS_OPTIONS, YEAR_OPTIONS } from '@/data';
import {
  buildDataQualityReport,
  clearImportedDatasets,
  loadCanonicalDatasets,
  loadImportedDatasetCsvMap,
  loadUserPreferences,
  parseAndValidateElectricity,
  parseAndValidateEmissionFactors,
  parseAndValidateTransportation,
  parseAndValidateWaste,
  saveImportedDatasetCsv,
  saveUserPreferences,
} from '@/services';
import type {
  DashboardFilterState,
  DatasetKey,
  DatasetQualitySummary,
  EcoScoreConfig,
  LoadedDatasetBundle,
  ModuleId,
  OrganicTreatmentAssumption,
  SavedScenario,
  ScenarioInputs,
  ScenarioPresetId,
  ThemeMode,
} from '@/types';

const DEFAULT_ORGANIC_ASSUMPTION: OrganicTreatmentAssumption = {
  enabled: false,
  compostedOrganicKg: 0,
  landfilledOrganicKg: 0,
};

export type DataLoadPhase = 'idle' | 'loading' | 'ready' | 'error';

export function computeAssumptionsHash(
  tariff: number,
  overrides: Record<string, number>,
): string {
  const sorted = Object.keys(overrides)
    .sort()
    .map((k) => `${k}=${overrides[k]}`)
    .join(';');
  return `t=${tariff}|${sorted}`;
}

export interface ImportDatasetOutcome {
  ok: boolean;
  summary: DatasetQualitySummary;
  errorMessage?: string;
}

interface EcoPulseState {
  activeModule: ModuleId;
  sidebarCollapsed: boolean;
  mobileMenuOpen: boolean;
  theme: ThemeMode;
  campusDisplayName: string;
  selectedCampusId: string;
  selectedYear: number;

  loadPhase: DataLoadPhase;
  loadError: string | null;
  bundle: LoadedDatasetBundle | null;
  datasetVersion: number;
  datasetSources: Record<DatasetKey, 'demo' | 'custom'>;
  storageWarning: string | null;

  filters: DashboardFilterState;
  activePresetId: ScenarioPresetId;
  scenarioInputs: ScenarioInputs;
  savedScenarios: SavedScenario[];
  electricityTariffInrPerKwh: number;
  organicAssumption: OrganicTreatmentAssumption;
  ecoScoreConfig: EcoScoreConfig;
  factorOverrides: Record<string, number>;
  factorOverrideReasons: Record<string, string>;
  sensitivityPct: number;
  activeCalculationDrawerKpiId: string | null;

  // Phase 6: Carbon Target Planner
  targetReductionPct: number;
  planningConstraints: PlanningConstraints;
  savedOptimizationPlans: SavedOptimizationPlan[];

  // Phase 7: Budget Optimizer
  availableBudgetInr: number;
  budgetObjective: BudgetOptimizationObjective;
  budgetConstraints: InterventionSelectionConstraints;
  interventionOverrides: Record<string, Partial<Pick<InterventionDefinition, 'implementationCostInr' | 'electricityReductionPct' | 'transportShiftPct' | 'wasteDiversionPct'>>>;
  savedBudgetPlans: SavedBudgetPlan[];

  // Phase 8: Smart Recommendations & Progress Tracking
  priorityWeights: PriorityWeights;
  trackedActions: TrackedAction[];

  // Phase 9: Presentation & Export UI
  exportModalOpen: boolean;
  demoModeOpen: boolean;

  setActiveModule: (moduleId: ModuleId) => void;
  toggleSidebarCollapsed: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setMobileMenuOpen: (open: boolean) => void;
  toggleTheme: () => void;
  setTheme: (theme: ThemeMode) => void;
  setCampusDisplayName: (name: string) => void;
  setSelectedCampusId: (campusId: string) => void;
  setSelectedYear: (year: number) => void;
  setActiveCalculationDrawerKpiId: (kpiId: string | null) => void;
  setExportModalOpen: (open: boolean) => void;
  setDemoModeOpen: (open: boolean) => void;
  clearStorageWarning: () => void;

  ensureDataLoaded: (forceReload?: boolean) => Promise<void>;
  importValidatedDataset: (
    key: DatasetKey,
    rawCsv: string,
    fileName: string,
  ) => Promise<ImportDatasetOutcome>;
  restoreDemoDatasets: () => Promise<void>;

  updateFilter: <K extends keyof DashboardFilterState>(
    key: K,
    value: DashboardFilterState[K],
  ) => void;
  resetFilters: () => void;

  updateScenarioInput: <K extends keyof ScenarioInputs>(
    key: K,
    value: ScenarioInputs[K],
  ) => void;
  applyScenarioPreset: (presetId: Exclude<ScenarioPresetId, 'custom'>) => void;
  resetScenarioInputs: () => void;
  saveScenario: (entry: Omit<SavedScenario, 'datasetVersion' | 'assumptionsHash' | 'isStale'>) => void;
  deleteSavedScenario: (id: string) => void;
  loadSavedScenario: (id: string) => void;

  setElectricityTariffInrPerKwh: (tariff: number) => void;
  setOrganicAssumption: (partial: Partial<OrganicTreatmentAssumption>) => void;
  setEcoScoreConfig: (config: EcoScoreConfig) => void;
  setSensitivityPct: (pct: number) => void;
  setFactorOverride: (factorId: string, value: number | null, reason?: string) => void;
  resetFactorOverrides: () => void;
  resetAllAssumptions: () => void;

  // Phase 6 actions
  setTargetReductionPct: (pct: number) => void;
  updatePlanningConstraints: (partial: Partial<PlanningConstraints>) => void;
  resetPlanningConstraints: () => void;
  applyStrategyToSimulator: (inputs: ScenarioInputs) => void;
  saveOptimizationPlan: (
    plan: Omit<SavedOptimizationPlan, 'datasetVersion' | 'assumptionsHash' | 'isStale'>,
  ) => void;
  deleteOptimizationPlan: (id: string) => void;

  // Phase 7 actions
  setAvailableBudgetInr: (budget: number) => void;
  setBudgetObjective: (obj: BudgetOptimizationObjective) => void;
  updateBudgetConstraints: (partial: Partial<InterventionSelectionConstraints>) => void;
  resetBudgetConstraints: () => void;
  setInterventionOverride: (
    id: string,
    partial: Partial<Pick<InterventionDefinition, 'implementationCostInr' | 'electricityReductionPct' | 'transportShiftPct' | 'wasteDiversionPct'>>,
  ) => void;
  resetInterventionOverrides: () => void;
  saveBudgetPlan: (
    plan: Omit<SavedBudgetPlan, 'datasetVersion' | 'assumptionsHash' | 'isStale'>,
  ) => void;
  deleteBudgetPlan: (id: string) => void;
  loadBudgetPlan: (id: string) => void;

  // Phase 8 actions
  setPriorityWeights: (weights: PriorityWeights) => void;
  addTrackedAction: (action: Omit<TrackedAction, 'updatedAt' | 'datasetVersion' | 'isStale'>) => void;
  updateTrackedAction: (
    recommendationId: string,
    partial: Partial<Omit<TrackedAction, 'recommendationId'>>,
  ) => { ok: boolean; error?: string };
  removeTrackedAction: (recommendationId: string) => void;
  resetTrackedActions: () => void;
}

function persistPrefsSnapshot(state: EcoPulseState): string | null {
  const res = saveUserPreferences({
    electricityTariffInrPerKwh: state.electricityTariffInrPerKwh,
    factorOverrides: state.factorOverrides,
    factorOverrideReasons: state.factorOverrideReasons,
    ecoScoreConfig: state.ecoScoreConfig,
    sensitivityPct: state.sensitivityPct,
    savedScenarios: state.savedScenarios,
    trackedActions: state.trackedActions,
    campusDisplayName: state.campusDisplayName,
  });
  return res.ok ? null : res.error ?? 'Failed to save preferences.';
}

function markStaleScenarios(
  scenarios: SavedScenario[],
  datasetVersion: number,
  assumptionsHash: string,
): SavedScenario[] {
  return scenarios.map((sc) => ({
    ...sc,
    isStale:
      sc.datasetVersion !== datasetVersion || sc.assumptionsHash !== assumptionsHash,
  }));
}

const initialPrefs = loadUserPreferences();

export const useEcoPulseStore = create<EcoPulseState>((set, get) => ({
  activeModule: 'overview',
  sidebarCollapsed: false,
  mobileMenuOpen: false,
  theme: 'light',
  campusDisplayName: initialPrefs.data?.campusDisplayName ?? CAMPUS_OPTIONS[0].name,
  selectedCampusId: CAMPUS_OPTIONS[0].id,
  selectedYear: YEAR_OPTIONS[0],

  loadPhase: 'idle',
  loadError: null,
  bundle: null,
  datasetVersion: 1,
  datasetSources: {
    electricity: 'demo',
    transportation: 'demo',
    waste: 'demo',
    emissionFactors: 'demo',
  },
  storageWarning: initialPrefs.ok ? null : initialPrefs.error ?? null,

  filters: { ...DEFAULT_FILTERS },
  activePresetId: 'baseline',
  scenarioInputs: {
    ...DEFAULT_SCENARIO_INPUTS,
    electricityTargetBuildingIds: [],
    customTargetMix: { ...DEFAULT_SCENARIO_INPUTS.customTargetMix },
    organicDiversion: { ...DEFAULT_SCENARIO_INPUTS.organicDiversion },
  },
  savedScenarios: initialPrefs.data?.savedScenarios ?? [],
  electricityTariffInrPerKwh:
    initialPrefs.data?.electricityTariffInrPerKwh ?? DEFAULT_ELECTRICITY_TARIFF_INR,
  organicAssumption: { ...DEFAULT_ORGANIC_ASSUMPTION },
  ecoScoreConfig: initialPrefs.data?.ecoScoreConfig ?? DEFAULT_ECOSCORE_CONFIG,
  factorOverrides: initialPrefs.data?.factorOverrides ?? {},
  factorOverrideReasons: initialPrefs.data?.factorOverrideReasons ?? {},
  sensitivityPct: initialPrefs.data?.sensitivityPct ?? 10,
  activeCalculationDrawerKpiId: null,

  targetReductionPct: 30,
  planningConstraints: {
    ...DEFAULT_PLANNING_CONSTRAINTS,
    eligibleBuildingIds: [],
    excludedBuildingIds: [],
    customTargetMix: { ...DEFAULT_PLANNING_CONSTRAINTS.customTargetMix },
  },
  savedOptimizationPlans: [],

  availableBudgetInr: 200000,
  budgetObjective: 'max-carbon',
  budgetConstraints: {
    requiredIds: [],
    excludedIds: [],
    categoryFilter: 'all',
  },
  interventionOverrides: {},
  savedBudgetPlans: [],

  priorityWeights: { ...DEFAULT_PRIORITY_WEIGHTS },
  trackedActions: initialPrefs.data?.trackedActions ?? [],

  exportModalOpen: false,
  demoModeOpen: false,

  setActiveModule: (activeModule) => set({ activeModule, mobileMenuOpen: false }),
  toggleSidebarCollapsed: () =>
    set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
  setMobileMenuOpen: (mobileMenuOpen) => set({ mobileMenuOpen }),
  toggleTheme: () => set((s) => ({ theme: s.theme === 'light' ? 'dark' : 'light' })),
  setTheme: (theme) => set({ theme }),
  setCampusDisplayName: (campusDisplayName) => {
    set({ campusDisplayName });
    const warn = persistPrefsSnapshot(get());
    if (warn) set({ storageWarning: warn });
  },
  setSelectedCampusId: (selectedCampusId) => set({ selectedCampusId }),
  setSelectedYear: (selectedYear) => set({ selectedYear }),
  setActiveCalculationDrawerKpiId: (activeCalculationDrawerKpiId) =>
    set({ activeCalculationDrawerKpiId }),
  setExportModalOpen: (exportModalOpen) => set({ exportModalOpen }),
  setDemoModeOpen: (demoModeOpen) => set({ demoModeOpen }),
  clearStorageWarning: () => set({ storageWarning: null }),

  ensureDataLoaded: async (forceReload = false) => {
    const state = get();
    if (!forceReload && (state.loadPhase === 'ready' || state.loadPhase === 'loading')) {
      return;
    }
    set({ loadPhase: 'loading', loadError: null });
    try {
      const demoBundle = await loadCanonicalDatasets(forceReload);
      let nextBundle = demoBundle;
      const nextSources: Record<DatasetKey, 'demo' | 'custom'> = {
        electricity: 'demo',
        transportation: 'demo',
        waste: 'demo',
        emissionFactors: 'demo',
      };

      // Check IndexedDB for previously imported custom datasets (never fails hard)
      const storedRes = await loadImportedDatasetCsvMap();
      if (storedRes.ok && storedRes.data) {
        let elec = demoBundle.electricity;
        let elecSum = demoBundle.qualityReport.datasets.electricity;
        let trans = demoBundle.transportation;
        let transSum = demoBundle.qualityReport.datasets.transportation;
        let waste = demoBundle.waste;
        let wasteSum = demoBundle.qualityReport.datasets.waste;
        let factors = demoBundle.emissionFactors;
        let factorSum = demoBundle.qualityReport.datasets.emissionFactors;
        let hadLeadingBlank = demoBundle.qualityReport.hasLeadingBlankLineInFactors;
        let changed = false;

        if (storedRes.data.electricity) {
          const parsed = parseAndValidateElectricity(
            storedRes.data.electricity.rawCsv,
            storedRes.data.electricity.fileName,
          );
          if (parsed.summary.invalidRecords === 0 && parsed.summary.duplicateRecords === 0 && parsed.records.length > 0) {
            elec = parsed.records;
            elecSum = parsed.summary;
            nextSources.electricity = 'custom';
            changed = true;
          }
        }
        if (storedRes.data.transportation) {
          const parsed = parseAndValidateTransportation(
            storedRes.data.transportation.rawCsv,
            storedRes.data.transportation.fileName,
          );
          if (parsed.summary.invalidRecords === 0 && parsed.summary.duplicateRecords === 0 && parsed.records.length > 0) {
            trans = parsed.records;
            transSum = parsed.summary;
            nextSources.transportation = 'custom';
            changed = true;
          }
        }
        if (storedRes.data.waste) {
          const parsed = parseAndValidateWaste(
            storedRes.data.waste.rawCsv,
            storedRes.data.waste.fileName,
          );
          if (parsed.summary.invalidRecords === 0 && parsed.summary.duplicateRecords === 0 && parsed.records.length > 0) {
            waste = parsed.records;
            wasteSum = parsed.summary;
            nextSources.waste = 'custom';
            changed = true;
          }
        }
        if (storedRes.data.emissionFactors) {
          const parsed = parseAndValidateEmissionFactors(
            storedRes.data.emissionFactors.rawCsv,
            storedRes.data.emissionFactors.fileName,
          );
          if (parsed.summary.invalidRecords === 0 && parsed.summary.duplicateRecords === 0 && parsed.records.length > 0) {
            factors = parsed.records;
            factorSum = parsed.summary;
            hadLeadingBlank = Boolean(parsed.hadLeadingBlankLine);
            nextSources.emissionFactors = 'custom';
            changed = true;
          }
        }

        if (changed) {
          nextBundle = {
            electricity: elec,
            transportation: trans,
            waste,
            emissionFactors: factors,
            qualityReport: buildDataQualityReport({
              electricity: elecSum,
              transportation: transSum,
              waste: wasteSum,
              emissionFactors: factorSum,
              factors,
              transportationRecords: trans,
              hasLeadingBlankLineInFactors: hadLeadingBlank,
            }),
          };
        }
      }

      set({
        bundle: nextBundle,
        datasetSources: nextSources,
        loadPhase: 'ready',
        loadError: null,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unexpected error loading campus datasets.';
      set({ loadPhase: 'error', loadError: message });
    }
  },

  importValidatedDataset: async (key, rawCsv, fileName) => {
    const current = get();
    if (!current.bundle) {
      return {
        ok: false,
        summary: {
          dataset: key,
          fileName,
          totalRowsLoaded: 0,
          validRecords: 0,
          invalidRecords: 1,
          missingValues: 0,
          duplicateRecords: 0,
          missingDates: [],
          minDate: null,
          maxDate: null,
          negativeValueCount: 0,
          zeroDenominatorCount: 0,
          warnings: [],
          issues: [
            {
              dataset: key,
              severity: 'error',
              code: 'BUNDLE_NOT_READY',
              message: 'Base dataset bundle is not loaded yet.',
            },
          ],
        },
        errorMessage: 'Base dataset bundle is not loaded yet.',
      };
    }

    let elec = current.bundle.electricity;
    let elecSum = current.bundle.qualityReport.datasets.electricity;
    let trans = current.bundle.transportation;
    let transSum = current.bundle.qualityReport.datasets.transportation;
    let waste = current.bundle.waste;
    let wasteSum = current.bundle.qualityReport.datasets.waste;
    let factors = current.bundle.emissionFactors;
    let factorSum = current.bundle.qualityReport.datasets.emissionFactors;
    let hadLeadingBlank = current.bundle.qualityReport.hasLeadingBlankLineInFactors;
    let activeSummary: DatasetQualitySummary;

    if (key === 'electricity') {
      const parsed = parseAndValidateElectricity(rawCsv, fileName);
      activeSummary = parsed.summary;
      if (parsed.summary.invalidRecords > 0 || parsed.summary.duplicateRecords > 0 || parsed.records.length === 0) {
        return {
          ok: false,
          summary: activeSummary,
          errorMessage: 'Import blocked: validation failed. Existing active dataset preserved.',
        };
      }
      elec = parsed.records;
      elecSum = parsed.summary;
    } else if (key === 'transportation') {
      const parsed = parseAndValidateTransportation(rawCsv, fileName);
      activeSummary = parsed.summary;
      if (parsed.summary.invalidRecords > 0 || parsed.summary.duplicateRecords > 0 || parsed.records.length === 0) {
        return {
          ok: false,
          summary: activeSummary,
          errorMessage: 'Import blocked: validation failed. Existing active dataset preserved.',
        };
      }
      trans = parsed.records;
      transSum = parsed.summary;
    } else if (key === 'waste') {
      const parsed = parseAndValidateWaste(rawCsv, fileName);
      activeSummary = parsed.summary;
      if (parsed.summary.invalidRecords > 0 || parsed.summary.duplicateRecords > 0 || parsed.records.length === 0) {
        return {
          ok: false,
          summary: activeSummary,
          errorMessage: 'Import blocked: validation failed. Existing active dataset preserved.',
        };
      }
      waste = parsed.records;
      wasteSum = parsed.summary;
    } else {
      const parsed = parseAndValidateEmissionFactors(rawCsv, fileName);
      activeSummary = parsed.summary;
      if (parsed.summary.invalidRecords > 0 || parsed.summary.duplicateRecords > 0 || parsed.records.length === 0) {
        return {
          ok: false,
          summary: activeSummary,
          errorMessage: 'Import blocked: validation failed. Existing active dataset preserved.',
        };
      }
      factors = parsed.records;
      factorSum = parsed.summary;
      hadLeadingBlank = Boolean(parsed.hadLeadingBlankLine);
    }

    const storageRes = await saveImportedDatasetCsv(key, rawCsv, fileName);
    const nextVersion = current.datasetVersion + 1;
    const nextHash = computeAssumptionsHash(
      current.electricityTariffInrPerKwh,
      current.factorOverrides,
    );

    const nextBundle: LoadedDatasetBundle = {
      electricity: elec,
      transportation: trans,
      waste,
      emissionFactors: factors,
      qualityReport: buildDataQualityReport({
        electricity: elecSum,
        transportation: transSum,
        waste: wasteSum,
        emissionFactors: factorSum,
        factors,
        transportationRecords: trans,
        hasLeadingBlankLineInFactors: hadLeadingBlank,
      }),
    };

    const nextScenarios = markStaleScenarios(
      current.savedScenarios,
      nextVersion,
      nextHash,
    );

    set({
      bundle: nextBundle,
      datasetVersion: nextVersion,
      datasetSources: { ...current.datasetSources, [key]: 'custom' },
      savedScenarios: nextScenarios,
      storageWarning: storageRes.ok ? null : storageRes.error ?? 'IndexedDB save failed.',
    });
    persistPrefsSnapshot(get());

    return { ok: true, summary: activeSummary };
  },

  restoreDemoDatasets: async () => {
    set({ loadPhase: 'loading', loadError: null });
    const clearRes = await clearImportedDatasets();
    try {
      const demoBundle = await loadCanonicalDatasets(true);
      const nextVersion = get().datasetVersion + 1;
      const hash = computeAssumptionsHash(
        get().electricityTariffInrPerKwh,
        get().factorOverrides,
      );
      set((s) => ({
        bundle: demoBundle,
        datasetVersion: nextVersion,
        datasetSources: {
          electricity: 'demo',
          transportation: 'demo',
          waste: 'demo',
          emissionFactors: 'demo',
        },
        savedScenarios: markStaleScenarios(s.savedScenarios, nextVersion, hash),
        filters: { ...DEFAULT_FILTERS },
        loadPhase: 'ready',
        loadError: null,
        storageWarning: clearRes.ok ? null : clearRes.error ?? null,
      }));
      persistPrefsSnapshot(get());
    } catch (err) {
      set({
        loadPhase: 'error',
        loadError:
          err instanceof Error ? err.message : 'Failed to restore demo datasets.',
      });
    }
  },

  updateFilter: (key, value) =>
    set((s) => {
      const next: DashboardFilterState = { ...s.filters, [key]: value };
      if (key === 'month' && value !== null) {
        next.quarter = null;
        next.startDate = null;
        next.endDate = null;
      } else if (key === 'quarter' && value !== null) {
        next.month = null;
        next.startDate = null;
        next.endDate = null;
      } else if ((key === 'startDate' || key === 'endDate') && value !== null) {
        next.month = null;
        next.quarter = null;
      }
      return { filters: next };
    }),
  resetFilters: () => set({ filters: { ...DEFAULT_FILTERS } }),

  updateScenarioInput: (key, value) =>
    set((s) => ({
      activePresetId: 'custom',
      scenarioInputs: {
        ...s.scenarioInputs,
        [key]:
          key === 'electricityReductionPct' && typeof value === 'number'
            ? Math.max(0, Math.min(50, value))
            : key === 'greenCommutingShiftPct' && typeof value === 'number'
              ? Math.max(0, Math.min(60, value))
              : key === 'recyclingIncreasePct' && typeof value === 'number'
                ? Math.max(0, Math.min(100, value))
                : value,
      },
    })),

  applyScenarioPreset: (presetId) =>
    set((s) => {
      const preset = SCENARIO_PRESETS[presetId];
      return {
        activePresetId: presetId,
        scenarioInputs: {
          ...s.scenarioInputs,
          ...preset.inputs,
          electricityTargetBuildingIds: [
            ...(preset.inputs.electricityTargetBuildingIds ?? []),
          ],
          customTargetMix: {
            ...(preset.inputs.customTargetMix ?? s.scenarioInputs.customTargetMix),
          },
          organicDiversion: {
            ...s.scenarioInputs.organicDiversion,
          },
        },
      };
    }),

  resetScenarioInputs: () =>
    set({
      activePresetId: 'baseline',
      scenarioInputs: {
        ...DEFAULT_SCENARIO_INPUTS,
        electricityTargetBuildingIds: [],
        customTargetMix: { ...DEFAULT_SCENARIO_INPUTS.customTargetMix },
        organicDiversion: { ...DEFAULT_SCENARIO_INPUTS.organicDiversion },
      },
    }),

  saveScenario: (entry) => {
    const s = get();
    const saved: SavedScenario = {
      ...entry,
      datasetVersion: s.datasetVersion,
      assumptionsHash: computeAssumptionsHash(
        s.electricityTariffInrPerKwh,
        s.factorOverrides,
      ),
      isStale: false,
    };
    set({ savedScenarios: [saved, ...s.savedScenarios] });
    const warn = persistPrefsSnapshot(get());
    if (warn) set({ storageWarning: warn });
  },

  deleteSavedScenario: (id) => {
    set((s) => ({
      savedScenarios: s.savedScenarios.filter((item) => item.id !== id),
    }));
    const warn = persistPrefsSnapshot(get());
    if (warn) set({ storageWarning: warn });
  },

  loadSavedScenario: (id) =>
    set((s) => {
      const found = s.savedScenarios.find((item) => item.id === id);
      if (!found) return s;
      return {
        activePresetId: found.presetId,
        electricityTariffInrPerKwh: found.electricityTariffInrPerKwh,
        scenarioInputs: {
          ...found.inputs,
          electricityTargetBuildingIds: [...found.inputs.electricityTargetBuildingIds],
          customTargetMix: { ...found.inputs.customTargetMix },
          organicDiversion: { ...found.inputs.organicDiversion },
        },
      };
    }),

  setElectricityTariffInrPerKwh: (value) => {
    const nextTariff =
      Number.isFinite(value) && value >= 0 ? value : DEFAULT_ELECTRICITY_TARIFF_INR;
    set((s) => {
      const hash = computeAssumptionsHash(nextTariff, s.factorOverrides);
      return {
        electricityTariffInrPerKwh: nextTariff,
        savedScenarios: markStaleScenarios(s.savedScenarios, s.datasetVersion, hash),
      };
    });
    const warn = persistPrefsSnapshot(get());
    if (warn) set({ storageWarning: warn });
  },

  setOrganicAssumption: (partial) =>
    set((s) => ({
      organicAssumption: {
        ...s.organicAssumption,
        ...partial,
      },
    })),

  setEcoScoreConfig: (ecoScoreConfig) => {
    set({ ecoScoreConfig });
    const warn = persistPrefsSnapshot(get());
    if (warn) set({ storageWarning: warn });
  },

  setSensitivityPct: (pct) => {
    const clamped = Math.max(0, Math.min(50, Number.isFinite(pct) ? pct : 10));
    set({ sensitivityPct: clamped });
    const warn = persistPrefsSnapshot(get());
    if (warn) set({ storageWarning: warn });
  },

  setFactorOverride: (factorId, value, reason) => {
    // Disallow overriding NOT_ASSIGNED waste material factors without compatible pathway
    if (['EF010', 'EF011', 'EF012', 'EF013', 'EF014'].includes(factorId)) {
      return;
    }
    set((s) => {
      const nextOverrides = { ...s.factorOverrides };
      const nextReasons = { ...s.factorOverrideReasons };
      if (value === null || !Number.isFinite(value) || value < 0) {
        delete nextOverrides[factorId];
        delete nextReasons[factorId];
      } else {
        nextOverrides[factorId] = value;
        nextReasons[factorId] = reason?.trim() || 'User assumption override';
      }
      const hash = computeAssumptionsHash(s.electricityTariffInrPerKwh, nextOverrides);
      return {
        factorOverrides: nextOverrides,
        factorOverrideReasons: nextReasons,
        savedScenarios: markStaleScenarios(s.savedScenarios, s.datasetVersion, hash),
      };
    });
    const warn = persistPrefsSnapshot(get());
    if (warn) set({ storageWarning: warn });
  },

  resetFactorOverrides: () => {
    set((s) => {
      const hash = computeAssumptionsHash(s.electricityTariffInrPerKwh, {});
      return {
        factorOverrides: {},
        factorOverrideReasons: {},
        savedScenarios: markStaleScenarios(s.savedScenarios, s.datasetVersion, hash),
      };
    });
    const warn = persistPrefsSnapshot(get());
    if (warn) set({ storageWarning: warn });
  },

  resetAllAssumptions: () => {
    set((s) => {
      const hash = computeAssumptionsHash(DEFAULT_ELECTRICITY_TARIFF_INR, {});
      return {
        electricityTariffInrPerKwh: DEFAULT_ELECTRICITY_TARIFF_INR,
        factorOverrides: {},
        factorOverrideReasons: {},
        ecoScoreConfig: DEFAULT_ECOSCORE_CONFIG,
        sensitivityPct: 10,
        savedScenarios: markStaleScenarios(s.savedScenarios, s.datasetVersion, hash),
        savedOptimizationPlans: s.savedOptimizationPlans.map((p) => ({
          ...p,
          isStale: p.datasetVersion !== s.datasetVersion || p.assumptionsHash !== hash,
        })),
      };
    });
    const warn = persistPrefsSnapshot(get());
    if (warn) set({ storageWarning: warn });
  },

  setTargetReductionPct: (pct) =>
    set({
      targetReductionPct: Math.max(
        0,
        Math.min(100, Number.isFinite(pct) ? pct : 0),
      ),
    }),

  updatePlanningConstraints: (partial) =>
    set((s) => ({
      planningConstraints: {
        ...s.planningConstraints,
        ...partial,
      },
    })),

  resetPlanningConstraints: () =>
    set({
      targetReductionPct: 30,
      planningConstraints: {
        ...DEFAULT_PLANNING_CONSTRAINTS,
        eligibleBuildingIds: [],
        excludedBuildingIds: [],
        customTargetMix: { ...DEFAULT_PLANNING_CONSTRAINTS.customTargetMix },
      },
    }),

  applyStrategyToSimulator: (inputs) =>
    set({
      activePresetId: 'custom',
      scenarioInputs: {
        ...inputs,
        electricityTargetBuildingIds: [...inputs.electricityTargetBuildingIds],
        customTargetMix: { ...inputs.customTargetMix },
        organicDiversion: { ...inputs.organicDiversion },
      },
      activeModule: 'scenario-simulator',
    }),

  saveOptimizationPlan: (plan) =>
    set((s) => ({
      savedOptimizationPlans: [
        {
          ...plan,
          datasetVersion: s.datasetVersion,
          assumptionsHash: computeAssumptionsHash(
            s.electricityTariffInrPerKwh,
            s.factorOverrides,
          ),
          isStale: false,
        },
        ...s.savedOptimizationPlans,
      ],
    })),

  deleteOptimizationPlan: (id) =>
    set((s) => ({
      savedOptimizationPlans: s.savedOptimizationPlans.filter((p) => p.id !== id),
    })),

  setAvailableBudgetInr: (budget) =>
    set({
      availableBudgetInr: Math.max(
        0,
        Math.round(Number.isFinite(budget) ? Math.min(budget, 100_000_000) : 0),
      ),
    }),

  setBudgetObjective: (budgetObjective) => set({ budgetObjective }),

  updateBudgetConstraints: (partial) =>
    set((s) => ({
      budgetConstraints: {
        ...s.budgetConstraints,
        ...partial,
      },
    })),

  resetBudgetConstraints: () =>
    set({
      availableBudgetInr: 200000,
      budgetObjective: 'max-carbon',
      budgetConstraints: {
        requiredIds: [],
        excludedIds: [],
        categoryFilter: 'all',
      },
    }),

  setInterventionOverride: (id, partial) =>
    set((s) => ({
      interventionOverrides: {
        ...s.interventionOverrides,
        [id]: {
          ...s.interventionOverrides[id],
          ...partial,
        },
      },
    })),

  resetInterventionOverrides: () => set({ interventionOverrides: {} }),

  saveBudgetPlan: (plan) =>
    set((s) => ({
      savedBudgetPlans: [
        {
          ...plan,
          datasetVersion: s.datasetVersion,
          assumptionsHash: computeAssumptionsHash(
            s.electricityTariffInrPerKwh,
            s.factorOverrides,
          ),
          isStale: false,
        },
        ...s.savedBudgetPlans,
      ],
    })),

  deleteBudgetPlan: (id) =>
    set((s) => ({
      savedBudgetPlans: s.savedBudgetPlans.filter((p) => p.id !== id),
    })),

  loadBudgetPlan: (id) =>
    set((s) => {
      const found = s.savedBudgetPlans.find((p) => p.id === id);
      if (!found) return s;
      return {
        availableBudgetInr: found.budgetInr,
        budgetObjective: found.objective,
      };
    }),

  setPriorityWeights: (priorityWeights) => set({ priorityWeights }),

  addTrackedAction: (action) => {
    const s = get();
    if (s.trackedActions.some((a) => a.recommendationId === action.recommendationId)) {
      return;
    }
    const next: TrackedAction = {
      ...action,
      updatedAt: new Date().toISOString(),
      datasetVersion: s.datasetVersion,
      isStale: false,
    };
    set({ trackedActions: [next, ...s.trackedActions] });
    const warn = persistPrefsSnapshot(get());
    if (warn) set({ storageWarning: warn });
  },

  updateTrackedAction: (recommendationId, partial) => {
    const s = get();
    const existing = s.trackedActions.find((a) => a.recommendationId === recommendationId);
    if (!existing) return { ok: false, error: 'Action not found.' };

    const start = partial.plannedStartDate !== undefined ? partial.plannedStartDate : existing.plannedStartDate;
    const end = partial.targetCompletionDate !== undefined ? partial.targetCompletionDate : existing.targetCompletionDate;
    if (start && end && end < start) {
      return {
        ok: false,
        error: 'Target completion date cannot be earlier than the planned start date.',
      };
    }

    set({
      trackedActions: s.trackedActions.map((a) =>
        a.recommendationId === recommendationId
          ? { ...a, ...partial, updatedAt: new Date().toISOString() }
          : a,
      ),
    });
    const warn = persistPrefsSnapshot(get());
    if (warn) set({ storageWarning: warn });
    return { ok: true };
  },

  removeTrackedAction: (recommendationId) => {
    set((s) => ({
      trackedActions: s.trackedActions.filter((a) => a.recommendationId !== recommendationId),
    }));
    const warn = persistPrefsSnapshot(get());
    if (warn) set({ storageWarning: warn });
  },

  resetTrackedActions: () => {
    set({ trackedActions: [] });
    const warn = persistPrefsSnapshot(get());
    if (warn) set({ storageWarning: warn });
  },
}));
