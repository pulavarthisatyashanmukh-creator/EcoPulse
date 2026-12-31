import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_ECOSCORE_CONFIG,
  DEFAULT_FILTERS,
  DEFAULT_SCENARIO_INPUTS,
  buildCalculationTrace,
  computeCampusSnapshot,
  evaluateScenario,
  runSensitivityAnalysis,
} from '@/calculations';
import {
  buildDatasetBundleFromRawCsv,
  createEmissionFactorRegistry,
  parseAndValidateElectricity,
  parseAndValidateEmissionFactors,
  saveUserPreferences,
} from '@/services';
import { useEcoPulseStore } from '@/store';
import { sanitizeCsvCell } from '@/utils';

const DATASETS_DIR = path.resolve(import.meta.dirname, '../../datasets');

const realBundle = buildDatasetBundleFromRawCsv({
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

describe('Phase 5 — Data Management, Transparency & Quality Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    useEcoPulseStore.setState({
      bundle: realBundle,
      loadPhase: 'ready',
      datasetVersion: 1,
      datasetSources: {
        electricity: 'demo',
        transportation: 'demo',
        waste: 'demo',
        emissionFactors: 'demo',
      },
      electricityTariffInrPerKwh: 8,
      factorOverrides: {},
      factorOverrideReasons: {},
      sensitivityPct: 10,
      savedScenarios: [],
      filters: { ...DEFAULT_FILTERS },
      storageWarning: null,
    });
  });

  it('1–4. rejects CSV imports with missing headers, duplicate keys, or invalid numeric values', () => {
    const missingHeader = 'date,building_id\n2027-01-01,B01\n';
    const res1 = parseAndValidateElectricity(missingHeader);
    expect(res1.summary.issues.some((i) => i.code === 'MISSING_HEADERS')).toBe(true);
    expect(res1.summary.invalidRecords).toBeGreaterThan(0);

    const dupAndBad = [
      'date,year,month_number,month_name,day_of_week,is_weekend,building_id,building_name,building_type,electricity_consumption_kwh,estimated_daily_occupancy,data_status',
      '2027-01-01,2027,1,January,Friday,False,B01,Block A,Academic,100,20,CUSTOM_UPLOAD',
      '2027-01-01,2027,1,January,Friday,False,B01,Block A,Academic,100,20,CUSTOM_UPLOAD',
      '2027-01-02,2027,1,January,Saturday,True,B01,Block A,Academic,abc,10,CUSTOM_UPLOAD',
    ].join('\n');
    const res2 = parseAndValidateElectricity(dupAndBad);
    expect(res2.summary.duplicateRecords).toBe(1);
    expect(res2.summary.invalidRecords).toBe(1);
  });

  it('5–6. flags invalid emission factor units and keeps NOT_ASSIGNED factors locked', () => {
    const badUnitCsv = [
      'factor_id,category,applicable_item,factor_value,factor_unit,calculation_formula,scope_boundary,source_name,source_year,source_url,usage_note',
      'EF001,Electricity,Grid,0.675,tons per kWh,x,s,src,2026,,note',
    ].join('\n');
    const res = parseAndValidateEmissionFactors(badUnitCsv);
    expect(res.summary.issues.some((i) => i.code === 'INVALID_FACTOR_UNIT')).toBe(true);

    // Attempting to override NOT_ASSIGNED waste factor EF010 is blocked
    useEcoPulseStore.getState().setFactorOverride('EF010', 1.5, 'unsupported');
    expect(useEcoPulseStore.getState().factorOverrides.EF010).toBeUndefined();
  });

  it('7–9. supports editable tariff, factor overrides, and full assumption reset', () => {
    const baseRegistry = createEmissionFactorRegistry(realBundle.emissionFactors);
    const baseSnap = computeCampusSnapshot(realBundle, baseRegistry, DEFAULT_FILTERS);
    const baseScen = evaluateScenario(
      baseSnap,
      baseRegistry,
      { ...DEFAULT_SCENARIO_INPUTS, electricityReductionPct: 10 },
      8,
    );

    useEcoPulseStore.getState().setElectricityTariffInrPerKwh(12);
    useEcoPulseStore.getState().setFactorOverride('EF001', 0.8, 'Local grid test');

    const overState = useEcoPulseStore.getState();
    const overRegistry = createEmissionFactorRegistry(
      realBundle.emissionFactors,
      overState.factorOverrides,
    );
    const overSnap = computeCampusSnapshot(realBundle, overRegistry, DEFAULT_FILTERS);
    const overScen = evaluateScenario(
      overSnap,
      overRegistry,
      { ...DEFAULT_SCENARIO_INPUTS, electricityReductionPct: 10 },
      overState.electricityTariffInrPerKwh,
    );

    expect(overScen.estimatedElectricityBillSavingsInr).toBeCloseTo(
      baseScen.estimatedElectricityBillSavingsInr * 1.5,
      2,
    );
    expect(overSnap.electricityEmissionsKgCo2!).toBeGreaterThan(
      baseSnap.electricityEmissionsKgCo2!,
    );

    overState.resetAllAssumptions();
    expect(useEcoPulseStore.getState().electricityTariffInrPerKwh).toBe(8);
    expect(useEcoPulseStore.getState().factorOverrides).toEqual({});
  });

  it('10–12. generates accurate Calculation Explorer traces matching live KPIs', () => {
    const registry = createEmissionFactorRegistry(realBundle.emissionFactors);
    const snap = computeCampusSnapshot(realBundle, registry, DEFAULT_FILTERS);
    const scen = evaluateScenario(snap, registry, DEFAULT_SCENARIO_INPUTS, 8);

    const trace = buildCalculationTrace(
      'total-co2e',
      snap,
      scen,
      registry,
      DEFAULT_FILTERS,
      DEFAULT_ECOSCORE_CONFIG,
      {},
    );
    expect(trace).not.toBeNull();
    expect(trace?.finalResult).toContain('13,36,012.96184');
    expect(trace?.exclusionsAndLimitations.some((l) => l.includes('EF010–EF014'))).toBe(true);

    const recyclingTrace = buildCalculationTrace(
      'recycling-rate',
      snap,
      scen,
      registry,
      DEFAULT_FILTERS,
      DEFAULT_ECOSCORE_CONFIG,
      {},
    );
    expect(recyclingTrace?.finalResult).toBe('46.42%');
  });

  it('13. calculates illustrative sensitivity bounds without altering EF006/007 or EF010–014', () => {
    const registry = createEmissionFactorRegistry(realBundle.emissionFactors);
    const snap = computeCampusSnapshot(realBundle, registry, DEFAULT_FILTERS);
    const sens = runSensitivityAnalysis(snap, registry, 10);

    expect(sens.isIllustrativeOnly).toBe(true);
    expect(sens.lowerEstimateKgCo2e).toBeCloseTo(1336012.96184 * 0.9, 4);
    expect(sens.upperEstimateKgCo2e).toBeCloseTo(1336012.96184 * 1.1, 4);
    expect(sens.mostInfluentialFactor?.factorId).toBe('EF001');
    expect(sens.rankedFactorImpacts.some((f) => f.factorId === 'EF006')).toBe(false);
    expect(sens.rankedFactorImpacts.some((f) => f.factorId === 'EF010')).toBe(false);
  });

  it('14. rejects impossible organic waste diversion assumptions cleanly', () => {
    const registry = createEmissionFactorRegistry(realBundle.emissionFactors);
    const snap = computeCampusSnapshot(realBundle, registry, DEFAULT_FILTERS);
    const scen = evaluateScenario(
      snap,
      registry,
      {
        ...DEFAULT_SCENARIO_INPUTS,
        organicDiversion: {
          enabled: true,
          divertedFromLandfillToCompostKg: snap.waste.organicWasteKg + 1,
        },
      },
      8,
    );
    expect(scen.organicDiversion.valid).toBe(false);
    expect(scen.organicDiversion.warning).toBeTruthy();
  });

  it('15–17. preserves active dataset on failed import and marks saved scenarios stale on assumption/dataset change', async () => {
    useEcoPulseStore.getState().saveScenario({
      id: 's1',
      name: 'Baseline test',
      createdAt: '11:00',
      presetId: 'baseline',
      inputs: DEFAULT_SCENARIO_INPUTS,
      electricityTariffInrPerKwh: 8,
      summary: {
        baselineEmissionsKgCo2e: 1336012.96,
        projectedEmissionsKgCo2e: 1336012.96,
        avoidedEmissionsKgCo2e: 0,
        reductionPct: 0,
        electricitySavedKwh: 0,
        financialSavingsInr: 0,
        projectedRecyclingRatePct: 46.42,
        projectedEcoScore: 60,
      },
    });

    const beforeCount = useEcoPulseStore.getState().bundle!.electricity.length;
    const failed = await useEcoPulseStore
      .getState()
      .importValidatedDataset('electricity', 'bad,csv\n1,2', 'broken.csv');
    expect(failed.ok).toBe(false);
    expect(useEcoPulseStore.getState().bundle!.electricity.length).toBe(beforeCount);

    // Changing assumption flags previously saved scenario as stale
    useEcoPulseStore.getState().setElectricityTariffInrPerKwh(10);
    expect(useEcoPulseStore.getState().savedScenarios[0].isStale).toBe(true);
  });

  it('18–19. persists preferences and handles formula injection neutralization safely', () => {
    const res = saveUserPreferences({
      electricityTariffInrPerKwh: 9.5,
      factorOverrides: { EF001: 0.7 },
      factorOverrideReasons: { EF001: 'Audit' },
      ecoScoreConfig: DEFAULT_ECOSCORE_CONFIG,
      sensitivityPct: 15,
      savedScenarios: [],
      campusDisplayName: 'Demo Campus — 2027',
    });
    expect(res.ok).toBe(true);
    expect(sanitizeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(sanitizeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(sanitizeCsvCell('@HYPERLINK')).toBe("'@HYPERLINK");
    expect(sanitizeCsvCell('Normal text')).toBe('Normal text');
  });

  it('20. preserves exact Phase 4 reference scenario calculation with zero regressions', () => {
    const registry = createEmissionFactorRegistry(realBundle.emissionFactors);
    const snap = computeCampusSnapshot(realBundle, registry, DEFAULT_FILTERS);
    const scen = evaluateScenario(
      snap,
      registry,
      {
        ...DEFAULT_SCENARIO_INPUTS,
        electricityReductionPct: 20,
        greenCommutingShiftPct: 30,
        recyclingIncreasePct: 20,
        commuteShiftSource: 'both',
        commuteShiftTarget: 'M05',
      },
      8,
    );
    expect(scen.totalEmissionsAvoidedKgCo2e).toBeCloseTo(243063.924342, 6);
    expect(scen.projectedCombinedEmissionsKgCo2e).toBeCloseTo(1092949.037498, 6);
  });
});
