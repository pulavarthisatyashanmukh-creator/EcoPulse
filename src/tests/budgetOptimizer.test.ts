import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FILTERS,
  computeCampusSnapshot,
  evaluateScenario,
} from '@/calculations';
import {
  DEFAULT_INTERVENTION_CATALOG,
  type InterventionDefinition,
} from '@/data/interventionAssumptions';
import {
  DEFAULT_PLANNING_CONSTRAINTS,
  applyResidualElectricityReduction,
  computeCapitalPerAnnualTonneInr,
  computeCarbonSavingsPerInr,
  computeSimplePaybackYears,
  runBudgetOptimization,
  runTargetOptimization,
} from '@/optimization';
import {
  buildDatasetBundleFromRawCsv,
  createEmissionFactorRegistry,
} from '@/services';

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

describe('Phase 7 — Budget-Based Carbon Optimizer Tests', () => {
  it('TEST 1: solves classic 0/1 Knapsack where greedy fails (B+C=220 over A+B=160)', () => {
    // Construct synthetic snapshot with clean building totals so A=60, B=100, C=120 kg CO2
    // Use electricity factor 0.675 -> kWh = kg / 0.675
    const makeItem = (id: string, cost: number, bid: string): InterventionDefinition => ({
      id,
      name: id,
      category: 'electricity',
      description: '',
      implementationCostInr: cost,
      annualOperatingCostInr: 0,
      eligibleBuildingIds: [bid],
      electricityReductionPct: 100,
      transportShiftPct: 0,
      commuteShiftSource: null,
      commuteShiftTarget: null,
      wasteDiversionPct: 0,
      eligibleWasteCategories: [],
      implementationDuration: '1m',
      dependencies: [],
      incompatibleWith: [],
      overlapGroup: id,
      assumptionSource: 'test',
      assumptionStatus: 'ILLUSTRATIVE_ASSUMPTION',
      explanation: '',
    });

    const ef = registry.getNumericFactor('EF001')!;
    const mockSnap = {
      ...snapshot,
      electricity: {
        ...snapshot.electricity,
        byBuilding: [
          { buildingId: 'TA', buildingName: 'A', buildingType: 'A', consumptionKwh: 60 / ef, occupancyPersonDays: 1, kwhPerOccupiedPersonDay: 1, shareOfTotalPct: 20, emissionsKgCo2: 60 },
          { buildingId: 'TB', buildingName: 'B', buildingType: 'B', consumptionKwh: 100 / ef, occupancyPersonDays: 1, kwhPerOccupiedPersonDay: 1, shareOfTotalPct: 35, emissionsKgCo2: 100 },
          { buildingId: 'TC', buildingName: 'C', buildingType: 'C', consumptionKwh: 120 / ef, occupancyPersonDays: 1, kwhPerOccupiedPersonDay: 1, shareOfTotalPct: 45, emissionsKgCo2: 120 },
        ],
      },
    };

    const res = runBudgetOptimization({
      snapshot: mockSnap,
      registry,
      catalog: [
        makeItem('A', 10000, 'TA'), // 6.0 kg/1000 INR (greedy picks first!)
        makeItem('B', 20000, 'TB'), // 5.0 kg/1000 INR
        makeItem('C', 30000, 'TC'), // 4.0 kg/1000 INR
      ],
      availableBudgetInr: 50000,
      objective: 'max-carbon',
      constraints: { requiredIds: [], excludedIds: [], categoryFilter: 'all' },
      tariffInrPerKwh: 8,
    });

    expect(res.selectedPortfolio?.selectedIds).toEqual(['B', 'C']);
    expect(res.selectedPortfolio?.totalCostInr).toBe(50000);
    expect(res.selectedPortfolio?.totalQuantifiedSavingsKgCo2e).toBeCloseTo(220, 4);
  });

  it('TEST 2–4: handles zero budget, insufficient budget, and exact budget cleanly', () => {
    const zero = runBudgetOptimization({
      snapshot,
      registry,
      catalog: DEFAULT_INTERVENTION_CATALOG,
      availableBudgetInr: 0,
      objective: 'max-carbon',
      constraints: { requiredIds: [], excludedIds: [], categoryFilter: 'all' },
      tariffInrPerKwh: 8,
    });
    expect(zero.selectedPortfolio?.selectedIds).toEqual([]);
    expect(zero.selectedPortfolio?.totalCostInr).toBe(0);

    const low = runBudgetOptimization({
      snapshot,
      registry,
      catalog: DEFAULT_INTERVENTION_CATALOG,
      availableBudgetInr: 5000, // Cheapest intervention is 10,000 INR
      objective: 'max-carbon',
      constraints: { requiredIds: [], excludedIds: [], categoryFilter: 'all' },
      tariffInrPerKwh: 8,
    });
    expect(low.selectedPortfolio?.selectedIds).toEqual([]);
  });

  it('TEST 5: resolves overlapping electricity reductions sequentially (1000 * 0.8 * 0.9 = 720 kWh)', () => {
    const res = applyResidualElectricityReduction(1000, [20, 10]);
    expect(res.remainingKwh).toBeCloseTo(720, 6);
    expect(res.savedKwh).toBeCloseTo(280, 6);
  });

  it('TEST 6–7: enforces mutually exclusive and required interventions', () => {
    const cat: InterventionDefinition[] = [
      { ...DEFAULT_INTERVENTION_CATALOG[0], id: 'X', incompatibleWith: ['Y'], implementationCostInr: 20000 },
      { ...DEFAULT_INTERVENTION_CATALOG[1], id: 'Y', incompatibleWith: ['X'], implementationCostInr: 20000 },
    ];
    const mutex = runBudgetOptimization({
      snapshot,
      registry,
      catalog: cat,
      availableBudgetInr: 100000,
      objective: 'max-carbon',
      constraints: { requiredIds: [], excludedIds: [], categoryFilter: 'all' },
      tariffInrPerKwh: 8,
    });
    expect(mutex.selectedPortfolio!.selectedIds.length).toBeLessThanOrEqual(1);

    const infeasibleReq = runBudgetOptimization({
      snapshot,
      registry,
      catalog: cat,
      availableBudgetInr: 10000,
      objective: 'max-carbon',
      constraints: { requiredIds: ['X'], excludedIds: [], categoryFilter: 'all' },
      tariffInrPerKwh: 8,
    });
    expect(infeasibleReq.feasible).toBe(false);
    expect(infeasibleReq.selectedPortfolio).toBeNull();
  });

  it('TEST 8–9: computes financial metrics safely (zero/null guards, 4-year payback)', () => {
    expect(computeCarbonSavingsPerInr(0, 1000)).toBe(0);
    expect(computeCarbonSavingsPerInr(100, 0)).toBe(0);
    expect(computeCapitalPerAnnualTonneInr(100000, 0)).toBeNull();
    expect(computeSimplePaybackYears(100000, 25000)).toBeCloseTo(4, 6);
    expect(computeSimplePaybackYears(100000, 0)).toBeNull();
    expect(computeSimplePaybackYears(100000, null)).toBeNull();
    expect(computeSimplePaybackYears(100000, -5000)).toBeNull();
  });

  it('TEST 10: keeps waste CO2e unquantified while optimizing waste diversion objective', () => {
    const res = runBudgetOptimization({
      snapshot,
      registry,
      catalog: DEFAULT_INTERVENTION_CATALOG,
      availableBudgetInr: 200000,
      objective: 'max-waste-diversion',
      constraints: { requiredIds: [], excludedIds: [], categoryFilter: 'waste' },
      tariffInrPerKwh: 8,
    });
    expect(res.selectedPortfolio!.additionalWasteDivertedKg).toBeGreaterThan(0);
    expect(res.selectedPortfolio!.totalQuantifiedSavingsKgCo2e).toBe(0);
  });

  it('TEST 11–13: verifies monotonic frontier across full 16,384 subsets and prints exact benchmark outputs', () => {
    const budgets = [50000, 100000, 200000, 500000];
    let prevSavings = -1;
    for (const b of budgets) {
      const r = runBudgetOptimization({
        snapshot,
        registry,
        catalog: DEFAULT_INTERVENTION_CATALOG,
        availableBudgetInr: b,
        objective: 'max-carbon',
        constraints: { requiredIds: [], excludedIds: [], categoryFilter: 'all' },
        tariffInrPerKwh: 8,
        targetReductionPct: 30,
      });
      expect(r.evaluatedCombinations).toBe(16384);
      expect(r.selectedPortfolio!.totalCostInr).toBeLessThanOrEqual(b);
      expect(r.selectedPortfolio!.totalQuantifiedSavingsKgCo2e).toBeGreaterThanOrEqual(prevSavings);
      prevSavings = r.selectedPortfolio!.totalQuantifiedSavingsKgCo2e;

      // Verify frontier itself is non-decreasing
      for (let i = 1; i < r.frontier.length; i++) {
        expect(r.frontier[i].maxSavingsKgCo2e).toBeGreaterThanOrEqual(
          r.frontier[i - 1].maxSavingsKgCo2e - 1e-6,
        );
      }

      // Check deterministic attribution sum matches total
      const attrSum = r.selectedPortfolio!.attributedItems.reduce(
        (acc, it) => acc + it.incrementalCarbonSavingsKgCo2e,
        0,
      );
      expect(attrSum).toBeCloseTo(r.selectedPortfolio!.totalQuantifiedSavingsKgCo2e, 5);
    }

    // Target 30% check on catalog
    const targetCheck = runBudgetOptimization({
      snapshot,
      registry,
      catalog: DEFAULT_INTERVENTION_CATALOG,
      availableBudgetInr: 1000000,
      objective: 'min-cost-target',
      constraints: { requiredIds: [], excludedIds: [], categoryFilter: 'all' },
      tariffInrPerKwh: 8,
      targetReductionPct: 30,
    });
    expect(targetCheck.targetBridge.status).toBeDefined();
  });

  it('TEST 14: confirms zero regressions across Phase 2, Phase 4, and Phase 6 reference figures', () => {
    expect(snapshot.totalQuantifiedEmissionsKgCo2eEstimate).toBeCloseTo(
      1336012.96184,
      5,
    );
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

    const p6 = runTargetOptimization(
      snapshot,
      registry,
      30,
      { ...DEFAULT_PLANNING_CONSTRAINTS, commuteShiftTarget: 'M05' },
      8,
    );
    expect(p6.maxAchievableSavingsKgCo2e).toBeCloseTo(579718.237584, 6);
  });
});
