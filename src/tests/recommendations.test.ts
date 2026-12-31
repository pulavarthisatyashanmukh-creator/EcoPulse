import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_FILTERS,
  computeCampusSnapshot,
  evaluateScenario,
} from '@/calculations';
import { DEFAULT_INTERVENTION_CATALOG } from '@/data/interventionAssumptions';
import {
  DEFAULT_PLANNING_CONSTRAINTS,
  runBudgetOptimization,
  runTargetOptimization,
} from '@/optimization';
import {
  calculatePriorityScore,
  computeProgressSummary,
  computeTargetGapAnalysis,
  generateSmartRecommendations,
} from '@/recommendations';
import {
  buildDatasetBundleFromRawCsv,
  createEmissionFactorRegistry,
} from '@/services';
import { useEcoPulseStore } from '@/store';

const DATASETS_DIR = path.resolve(import.meta.dirname, '../../datasets');

const bundle = buildDatasetBundleFromRawCsv({
  electricityCsv: fs.readFileSync(
    path.join(DATASETS_DIR, 'campus_electricity_2027.csv'),
    'utf8',
  ),
  transportationCsv: fs.readFileSync(
    path.join(DATASETS_DIR, 'campus_transportation_2027.csv'),
    'utf8',
  ),
  wasteCsv: fs.readFileSync(
    path.join(DATASETS_DIR, 'campus_waste_recycling_2027.csv'),
    'utf8',
  ),
  emissionFactorsCsv: fs.readFileSync(
    path.join(DATASETS_DIR, 'campus_emission_factors_assumptions.csv'),
    'utf8',
  ),
});
const registry = createEmissionFactorRegistry(bundle.emissionFactors);
const snapshot = computeCampusSnapshot(bundle, registry, DEFAULT_FILTERS);

describe('Phase 8 — Smart Recommendations, Roadmap, Progress & Target Gap', () => {
  beforeEach(() => {
    localStorage.clear();
    useEcoPulseStore.setState({
      bundle,
      loadPhase: 'ready',
      trackedActions: [],
      datasetVersion: 1,
    });
  });

  it('generates deterministic, unique recommendations across electricity, transport, waste, and data quality', () => {
    const recs = generateSmartRecommendations({
      snapshot,
      registry,
      qualityReport: bundle.qualityReport,
      catalog: DEFAULT_INTERVENTION_CATALOG,
      tariffInrPerKwh: 8,
      targetReductionPct: 30,
      datasetVersion: 1,
    });

    const ids = recs.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(recs.some((r) => r.category === 'electricity')).toBe(true);
    expect(recs.some((r) => r.category === 'transportation')).toBe(true);
    expect(recs.some((r) => r.category === 'waste')).toBe(true);
    expect(recs.some((r) => r.category === 'data-quality')).toBe(true);

    // Waste recommendations must NEVER fabricate CO2e savings
    for (const w of recs.filter((r) => r.category === 'waste')) {
      expect(w.estimatedAnnualCarbonSavingsKgCo2e).toBeNull();
      expect(w.additionalWasteDiversionKg).toBeGreaterThan(0);
    }

    // Data quality items belong to Data Required band
    for (const dq of recs.filter((r) => r.category === 'data-quality')) {
      expect(dq.priority).toBe('Data Required');
      expect(dq.priorityScore).toBeNull();
    }
  });

  it('does not reward missing cost data in priority ranking', () => {
    const withCost = calculatePriorityScore({
      rankingGroup: 'quantified-carbon',
      carbonSavingsKgCo2e: 50000,
      wasteDivertedKg: null,
      costInr: 100000,
      durationLabel: '1–2 months',
      targetReductionPct: 30,
      baselineFootprintKgCo2e: 1336012.96,
    });
    const noCost = calculatePriorityScore({
      rankingGroup: 'quantified-carbon',
      carbonSavingsKgCo2e: 50000,
      wasteDivertedKg: null,
      costInr: null,
      durationLabel: '1–2 months',
      targetReductionPct: 30,
      baselineFootprintKgCo2e: 1336012.96,
    });
    expect(withCost.investmentEfficiency).not.toBeNull();
    expect(noCost.investmentEfficiency).toBeNull();
  });

  it('tracks actions, persists to localStorage, rejects invalid date ranges, and preserves baseline', () => {
    const baselineBefore = snapshot.totalQuantifiedEmissionsKgCo2eEstimate;

    useEcoPulseStore.getState().addTrackedAction({
      recommendationId: 'rec-intervention-int-e01',
      title: 'LED lighting improvements',
      category: 'electricity',
      status: 'Planned',
      department: 'Electrical Maintenance',
      stage: 'medium-term',
      plannedStartDate: '2027-02-01',
      targetCompletionDate: '2027-04-01',
      notes: '',
      linkedInterventionIds: ['INT-E01'],
    });

    const badDate = useEcoPulseStore
      .getState()
      .updateTrackedAction('rec-intervention-int-e01', {
        targetCompletionDate: '2027-01-10',
      });
    expect(badDate.ok).toBe(false);

    const completeRes = useEcoPulseStore
      .getState()
      .updateTrackedAction('rec-intervention-int-e01', { status: 'Completed' });
    expect(completeRes.ok).toBe(true);

    // Baseline stays strictly untouched
    const snapAfter = computeCampusSnapshot(bundle, registry, DEFAULT_FILTERS);
    expect(snapAfter.totalQuantifiedEmissionsKgCo2eEstimate).toBe(baselineBefore);

    // Deferred actions excluded from denominator
    useEcoPulseStore.getState().addTrackedAction({
      recommendationId: 'rec-2',
      title: 'Deferred item',
      category: 'waste',
      status: 'Deferred',
      department: 'Student Affairs',
      stage: 'long-term',
      plannedStartDate: null,
      targetCompletionDate: null,
      notes: '',
      linkedInterventionIds: [],
    });
    const summary = computeProgressSummary(useEcoPulseStore.getState().trackedActions);
    expect(summary.totalTracked).toBe(2);
    expect(summary.deferred).toBe(1);
    expect(summary.completionPct).toBeCloseTo(100, 6);
  });

  it('classifies 30% target as CATALOG_LIMITATION on original 2027 dataset with exact gap math', () => {
    const t30 = runTargetOptimization(
      snapshot,
      registry,
      30,
      { ...DEFAULT_PLANNING_CONSTRAINTS, commuteShiftTarget: 'M05' },
      8,
    );
    const b200k = runBudgetOptimization({
      snapshot,
      registry,
      catalog: DEFAULT_INTERVENTION_CATALOG,
      availableBudgetInr: 200000,
      objective: 'max-carbon',
      constraints: { requiredIds: [], excludedIds: [], categoryFilter: 'all' },
      tariffInrPerKwh: 8,
      targetReductionPct: 30,
    });
    const gap = computeTargetGapAnalysis({
      reportingPeriod: snapshot.periodLabel,
      desiredTargetPct: 30,
      targetResult: t30,
      budgetResult: b200k,
    });

    expect(gap.classification).toBe('CATALOG_LIMITATION');
    expect(gap.requiredSavingsKgCo2e).toBeCloseTo(400803.888552, 5);
    expect(gap.activityModelMaxPct).toBeCloseTo(43.391663, 4);
    expect(gap.catalogMaxPct).toBeCloseTo(17.706294, 4);
    expect(gap.catalogMaxSavingsKgCo2e).toBeCloseTo(236558.376965, 2);
    expect(gap.remainingCatalogCarbonGapKgCo2e).toBeCloseTo(164245.511587, 1);
    expect(gap.remainingCatalogPctPointGap).toBeCloseTo(12.293706, 3);
    expect(gap.minimumRequiredBudgetInr).toBeNull();
  });

  it('classifies achievable within budget, extra funding, exceeds activity model, and conflicting assumptions', () => {
    const t5 = runTargetOptimization(
      snapshot,
      registry,
      5,
      { ...DEFAULT_PLANNING_CONSTRAINTS, commuteShiftTarget: 'M05' },
      8,
    );
    const b100k = runBudgetOptimization({
      snapshot,
      registry,
      catalog: DEFAULT_INTERVENTION_CATALOG,
      availableBudgetInr: 100000,
      objective: 'max-carbon',
      constraints: { requiredIds: [], excludedIds: [], categoryFilter: 'all' },
      tariffInrPerKwh: 8,
      targetReductionPct: 5,
    });
    expect(
      computeTargetGapAnalysis({
        reportingPeriod: snapshot.periodLabel,
        desiredTargetPct: 5,
        targetResult: t5,
        budgetResult: b100k,
      }).classification,
    ).toBe('ACHIEVABLE_WITHIN_BUDGET');

    const b10k = runBudgetOptimization({
      snapshot,
      registry,
      catalog: DEFAULT_INTERVENTION_CATALOG,
      availableBudgetInr: 10000,
      objective: 'max-carbon',
      constraints: { requiredIds: [], excludedIds: [], categoryFilter: 'all' },
      tariffInrPerKwh: 8,
      targetReductionPct: 5,
    });
    expect(
      computeTargetGapAnalysis({
        reportingPeriod: snapshot.periodLabel,
        desiredTargetPct: 5,
        targetResult: t5,
        budgetResult: b10k,
      }).classification,
    ).toBe('ACHIEVABLE_WITH_EXTRA_FUNDING');

    const t60 = runTargetOptimization(
      snapshot,
      registry,
      60,
      { ...DEFAULT_PLANNING_CONSTRAINTS, commuteShiftTarget: 'M05' },
      8,
    );
    expect(
      computeTargetGapAnalysis({
        reportingPeriod: snapshot.periodLabel,
        desiredTargetPct: 60,
        targetResult: t60,
        budgetResult: b100k,
      }).classification,
    ).toBe('EXCEEDS_ACTIVITY_MODEL');

    const conflict = runTargetOptimization(
      snapshot,
      registry,
      10,
      {
        ...DEFAULT_PLANNING_CONSTRAINTS,
        maxElectricityReductionPct: 10,
        electricityLocked: true,
        lockedElectricityReductionPct: 40,
      },
      8,
    );
    expect(
      computeTargetGapAnalysis({
        reportingPeriod: snapshot.periodLabel,
        desiredTargetPct: 10,
        targetResult: conflict,
        budgetResult: b100k,
      }).classification,
    ).toBe('INCOMPATIBLE_ASSUMPTIONS');
  });

  it('preserves Phase 2, 4, 6, and 7 regression baseline figures', () => {
    expect(snapshot.totalQuantifiedEmissionsKgCo2eEstimate).toBeCloseTo(1336012.96184, 5);
    const p4 = evaluateScenario(
      snapshot,
      registry,
      {
        electricityReductionPct: 20,
        electricityTargetBuildingIds: [],
        recyclingIncreasePct: 20,
        greenCommutingShiftPct: 30,
        commuteShiftSource: 'both',
        commuteShiftTarget: 'M05',
        customTargetMix: DEFAULT_PLANNING_CONSTRAINTS.customTargetMix,
        organicDiversion: { enabled: false, divertedFromLandfillToCompostKg: 0 },
      },
      8,
    );
    expect(p4.totalEmissionsAvoidedKgCo2e).toBeCloseTo(243063.924342, 6);
  });
});
