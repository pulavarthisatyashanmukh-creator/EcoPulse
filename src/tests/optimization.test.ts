import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FILTERS,
  computeCampusSnapshot,
  evaluateScenario,
} from '@/calculations';
import {
  DEFAULT_PLANNING_CONSTRAINTS,
  runTargetOptimization,
} from '@/optimization';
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

describe('Phase 6 — Reverse Carbon Target Planner Regression Tests', () => {
  it('TEST 1 & 2: computes exact baseline and 30% target savings/footprint', () => {
    const res = runTargetOptimization(
      snapshot,
      registry,
      30,
      { ...DEFAULT_PLANNING_CONSTRAINTS, commuteShiftTarget: 'M05' },
      8,
    );
    expect(res.evaluatedCandidatesCount).toBe(51 * 61);
    expect(res.baselineFootprintKgCo2e).toBeCloseTo(1336012.96184, 5);
    expect(res.requiredSavingsKgCo2e).toBeCloseTo(400803.888552, 6);
    expect(res.targetFootprintKgCo2e).toBeCloseTo(935209.073288, 6);
    expect(res.status === 'ACHIEVABLE' || res.status === 'NEAR_LIMITS').toBe(true);
    expect(res.primaryStrategy).not.toBeNull();
    expect(res.primaryStrategy!.verifiedAgainstScenarioEngine).toBe(true);
  });

  it('TEST 3: electricity-only 30% target selects minimum feasible 43% (42% insufficient)', () => {
    const res = runTargetOptimization(
      snapshot,
      registry,
      30,
      {
        ...DEFAULT_PLANNING_CONSTRAINTS,
        transportLocked: true,
        lockedTransportShiftPct: 0,
      },
      8,
    );
    expect(res.primaryStrategy).not.toBeNull();
    expect(res.primaryStrategy!.candidate.transportShiftPct).toBe(0);
    expect(res.primaryStrategy!.candidate.electricityReductionPct).toBe(43);
    const c42 = res.candidates.find((c) => c.electricityReductionPct === 42);
    const c43 = res.candidates.find((c) => c.electricityReductionPct === 43);
    expect(c42?.feasible).toBe(false);
    expect(c43?.feasible).toBe(true);
  });

  it('TEST 4: matches exact maximum achievable reduction (50% elec + 60% private->bicycle)', () => {
    const res = runTargetOptimization(
      snapshot,
      registry,
      30,
      {
        ...DEFAULT_PLANNING_CONSTRAINTS,
        maxElectricityReductionPct: 50,
        maxTransportShiftPct: 60,
        commuteShiftSource: 'both',
        commuteShiftTarget: 'M05',
      },
      8,
    );
    expect(res.bestCandidateOverall!.electricityEmissionsAvoidedKgCo2).toBeCloseTo(
      467951.9445,
      4,
    );
    expect(res.bestCandidateOverall!.transportEmissionsAvoidedKgCo2e).toBeCloseTo(
      111766.293084,
      6,
    );
    expect(res.maxAchievableSavingsKgCo2e).toBeCloseTo(579718.237584, 6);
    expect(res.maxAchievableReductionPct).toBeCloseTo(43.391663, 4);
  });

  it('TEST 5: marks 60% target as UNACHIEVABLE with honest remaining gap and relaxation options', () => {
    const res = runTargetOptimization(
      snapshot,
      registry,
      60,
      {
        ...DEFAULT_PLANNING_CONSTRAINTS,
        commuteShiftTarget: 'M05',
      },
      8,
    );
    expect(res.status).toBe('UNACHIEVABLE');
    expect(res.primaryStrategy).toBeNull();
    expect(res.feasibleCandidatesCount).toBe(0);
    expect(res.remainingGapKgCo2e).toBeGreaterThan(0);
    expect(res.closestInfeasibleCandidate).not.toBeNull();
  });

  it('TEST 6: zero target recommends 0% electricity and 0% transport shift', () => {
    const res = runTargetOptimization(
      snapshot,
      registry,
      0,
      DEFAULT_PLANNING_CONSTRAINTS,
      8,
    );
    expect(res.status).toBe('TARGET_ALREADY_ACHIEVED');
    expect(res.primaryStrategy!.candidate.electricityReductionPct).toBe(0);
    expect(res.primaryStrategy!.candidate.transportShiftPct).toBe(0);
  });

  it('TEST 7: candidate evaluation matches Phase 4 Scenario Simulator engine exactly', () => {
    const res = runTargetOptimization(
      snapshot,
      registry,
      18,
      {
        ...DEFAULT_PLANNING_CONSTRAINTS,
        commuteShiftTarget: 'M05',
      },
      8,
    );
    const c2030 = res.candidates.find(
      (c) => c.electricityReductionPct === 20 && c.transportShiftPct === 30,
    )!;
    const sc = evaluateScenario(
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
    expect(c2030.avoidedEmissionsKgCo2e).toBeCloseTo(243063.924342, 6);
    expect(c2030.projectedFootprintKgCo2e).toBeCloseTo(1092949.037498, 6);
    expect(c2030.achievedReductionPct).toBeCloseTo(18.193231, 5);
    expect(c2030.avoidedEmissionsKgCo2e).toBeCloseTo(
      sc.totalEmissionsAvoidedKgCo2e!,
      6,
    );
  });

  it('TEST 8: locked 10% electricity + 0% transport cannot achieve 30% target', () => {
    const res = runTargetOptimization(
      snapshot,
      registry,
      30,
      {
        ...DEFAULT_PLANNING_CONSTRAINTS,
        electricityLocked: true,
        lockedElectricityReductionPct: 10,
        transportLocked: true,
        lockedTransportShiftPct: 0,
      },
      8,
    );
    expect(res.status).toBe('UNACHIEVABLE');
    expect(res.evaluatedCandidatesCount).toBe(1);
    expect(res.bindingConstraints.length).toBeGreaterThanOrEqual(2);
  });

  it('TEST 9: changing recycling target does NOT change quantified CO2e savings', () => {
    const rBase = runTargetOptimization(
      snapshot,
      registry,
      20,
      { ...DEFAULT_PLANNING_CONSTRAINTS, desiredRecyclingRatePct: null },
      8,
    );
    const rHigh = runTargetOptimization(
      snapshot,
      registry,
      20,
      { ...DEFAULT_PLANNING_CONSTRAINTS, desiredRecyclingRatePct: 80 },
      8,
    );
    expect(rHigh.primaryStrategy!.candidate.avoidedEmissionsKgCo2e).toBeCloseTo(
      rBase.primaryStrategy!.candidate.avoidedEmissionsKgCo2e,
      6,
    );
    expect(rHigh.primaryStrategy!.additionalWasteDivertedKg).toBeGreaterThan(0);
  });

  it('TEST 10: handles building filtering, conflicting locks, missing factors, zero baseline, bus vs bike, and apply flow', () => {
    // B08-only electricity target
    const b08Only = runTargetOptimization(
      snapshot,
      registry,
      10,
      {
        ...DEFAULT_PLANNING_CONSTRAINTS,
        eligibleBuildingIds: ['B08'],
        transportLocked: true,
        lockedTransportShiftPct: 0,
      },
      8,
    );
    expect(b08Only.explanation.eligibleBuildingsLabel).toContain('B08');

    // Conflicting locks (locked 40% > max 20%)
    const conflict = runTargetOptimization(
      snapshot,
      registry,
      10,
      {
        ...DEFAULT_PLANNING_CONSTRAINTS,
        maxElectricityReductionPct: 20,
        electricityLocked: true,
        lockedElectricityReductionPct: 40,
      },
      8,
    );
    expect(conflict.status).toBe('CONFLICTING_CONSTRAINTS');

    // Bus max savings < bicycle max savings
    const bus = runTargetOptimization(
      snapshot,
      registry,
      30,
      { ...DEFAULT_PLANNING_CONSTRAINTS, commuteShiftTarget: 'M01' },
      8,
    );
    const bike = runTargetOptimization(
      snapshot,
      registry,
      30,
      { ...DEFAULT_PLANNING_CONSTRAINTS, commuteShiftTarget: 'M05' },
      8,
    );
    expect(bus.maxAchievableSavingsKgCo2e!).toBeLessThan(
      bike.maxAchievableSavingsKgCo2e!,
    );

    // Missing factors -> INSUFFICIENT_DATA
    const emptyReg = createEmissionFactorRegistry([]);
    const emptySnap = computeCampusSnapshot(bundle, emptyReg, DEFAULT_FILTERS);
    const insufficient = runTargetOptimization(
      emptySnap,
      emptyReg,
      20,
      DEFAULT_PLANNING_CONSTRAINTS,
      8,
    );
    expect(insufficient.status).toBe('INSUFFICIENT_DATA');

    // Independent exhaustive minimum effort proof on primary balanced plan
    const balancedBest = bike.strategies.find((s) =>
      s.matchedPreferences.includes('balanced'),
    )!;
    const minFeasibleEffort = Math.min(
      ...bike.candidates
        .filter((c) => c.feasible)
        .map((c) => c.neutralBalancedEffortScore),
    );
    expect(balancedBest.neutralBalancedEffortScore).toBeCloseTo(
      minFeasibleEffort,
      9,
    );

    // Apply Strategy to Scenario Simulator transfers exact inputs & switches module
    useEcoPulseStore
      .getState()
      .applyStrategyToSimulator(balancedBest.toScenarioInputs());
    expect(useEcoPulseStore.getState().activeModule).toBe('scenario-simulator');
    expect(useEcoPulseStore.getState().scenarioInputs.electricityReductionPct).toBe(
      balancedBest.candidate.electricityReductionPct,
    );
    expect(useEcoPulseStore.getState().scenarioInputs.greenCommutingShiftPct).toBe(
      balancedBest.candidate.transportShiftPct,
    );
  });
});
