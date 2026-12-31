import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FILTERS,
  DEFAULT_SCENARIO_INPUTS,
  calculateElectricitySummary,
  calculateTransportationSummary,
  calculateWasteSummary,
  computeCampusSnapshot,
  detectCampusHotspots,
  evaluateScenario,
} from '@/calculations';
import {
  buildDatasetBundleFromRawCsv,
  convertFactorValueToKgPerActivity,
  createEmissionFactorRegistry,
  parseAndValidateElectricity,
  parseAndValidateEmissionFactors,
  parseAndValidateWaste,
  parseStrictBoolean,
  validateCampusPopulation,
} from '@/services';

const DATASETS_DIR = path.resolve(import.meta.dirname, '../../datasets');

function loadRealBundle() {
  return buildDatasetBundleFromRawCsv({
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
}

describe('Phase 2 Regression Tests — Canonical 2027 Datasets', () => {
  const bundle = loadRealBundle();
  const registry = createEmissionFactorRegistry(bundle.emissionFactors);
  const snapshot = computeCampusSnapshot(bundle, registry, DEFAULT_FILTERS);

  it('loads exact expected record counts with zero invalid or duplicate rows', () => {
    expect(bundle.electricity).toHaveLength(2920);
    expect(bundle.transportation).toHaveLength(2190);
    expect(bundle.waste).toHaveLength(17520);
    expect(bundle.emissionFactors).toHaveLength(14);
    expect(bundle.qualityReport.totalInvalidRecords).toBe(0);
    expect(bundle.qualityReport.totalDuplicateRecords).toBe(0);
    expect(bundle.qualityReport.hasLeadingBlankLineInFactors).toBe(true);
  });

  it('validates consistent enrolled student population of 2000 (not summed across 365 days)', () => {
    expect(bundle.qualityReport.populationConsistentAcrossDates).toBe(true);
    expect(bundle.qualityReport.validatedEnrolledPopulation).toBe(2000);
    expect(bundle.qualityReport.populationValuesObserved).toEqual([2000]);
  });

  it('matches independently verified full-year 2027 baseline calculations', () => {
    expect(snapshot.electricity.totalConsumptionKwh).toBeCloseTo(1386524.28, 2);
    expect(snapshot.electricity.totalEmissionsKgCo2).toBeCloseTo(935903.889, 3);
    expect(snapshot.transportation.totalEmissionsKgCo2e).toBeCloseTo(400109.07284, 5);
    expect(snapshot.totalQuantifiedEmissionsKgCo2eEstimate).toBeCloseTo(
      1336012.96184,
      5,
    );
    expect(snapshot.waste.totalWasteKg).toBeCloseTo(9323.458, 3);
    expect(snapshot.waste.totalRecycledKg).toBeCloseTo(4328.369, 3);
    expect(snapshot.waste.overallRecyclingRatePct).toBeCloseTo(46.42450258, 6);
    expect(snapshot.perStudentEmissionsKgCo2eEstimate).toBeCloseTo(668.00648092, 6);
  });

  it('keeps waste emissions unquantified (null, never zero) by default', () => {
    expect(snapshot.wasteIncluded).toBe(false);
    expect(snapshot.organicWasteEmissionsKgCo2e).toBeNull();
    expect(snapshot.coverageDisclosure).toBe(
      'Electricity and transportation included. Waste emissions are not quantified.',
    );
  });

  it('keeps EF010–EF014 explicitly NOT_ASSIGNED', () => {
    const unassigned = bundle.emissionFactors.filter((f) => f.status === 'NOT_ASSIGNED');
    expect(unassigned.map((f) => f.factorId)).toEqual([
      'EF010',
      'EF011',
      'EF012',
      'EF013',
      'EF014',
    ]);
    unassigned.forEach((f) => {
      expect(f.factorValue).toBeNull();
      expect(convertFactorValueToKgPerActivity(f)).toBeNull();
    });
  });

  it('produces all 12 monthly buckets and detects 8 structured hotspots', () => {
    expect(snapshot.electricity.monthly).toHaveLength(12);
    expect(snapshot.transportation.monthly).toHaveLength(12);
    expect(snapshot.waste.monthly).toHaveLength(12);

    const hotspots = detectCampusHotspots(snapshot);
    expect(hotspots).toHaveLength(8);
    expect(hotspots.every((h) => h.calculationMethodology.length > 0)).toBe(true);
  });

  it('marks partial-period filters accurately and never annualizes', () => {
    const janSnapshot = computeCampusSnapshot(bundle, registry, {
      ...DEFAULT_FILTERS,
      month: 1,
    });
    expect(janSnapshot.isPartialPeriod).toBe(true);
    expect(janSnapshot.periodLabel).toBe('Jan 2027');
    expect(janSnapshot.electricity.totalConsumptionKwh).toBeLessThan(
      snapshot.electricity.totalConsumptionKwh,
    );
  });

  it('conserves passenger-km and avoids double counting in scenario evaluations', () => {
    const res = evaluateScenario(
      snapshot,
      registry,
      {
        ...DEFAULT_SCENARIO_INPUTS,
        electricityReductionPct: 10,
        greenCommutingShiftPct: 20,
        recyclingIncreasePct: 5,
        commuteShiftSource: 'both',
        commuteShiftTarget: 'M01',
      },
      8,
    );
    expect(res.electricitySavedKwh).toBeCloseTo(138652.428, 3);
    expect(res.estimatedElectricityBillSavingsInr).toBeCloseTo(138652.428 * 8, 2);
    expect(res.electricityEmissionsAvoidedKgCo2).toBeCloseTo(93590.3889, 4);
    expect(res.shiftedPrivatePassengerKm).toBeCloseTo(
      snapshot.transportation.modeShiftPotential.privatePassengerKm * 0.2,
      4,
    );
    expect(res.projectedRecyclingRatePct).toBeCloseTo(
      snapshot.waste.overallRecyclingRatePct + 5,
      6,
    );
  });

  it('matches Phase 4 reference scenario (20% elec, 30% private->bicycle, +20 pp recycling, no organic assumption)', () => {
    const baselineCopy = JSON.stringify(snapshot.electricity.totalConsumptionKwh);
    const res = evaluateScenario(
      snapshot,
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

    expect(res.baselineCombinedEmissionsKgCo2e).toBeCloseTo(1336012.96184, 5);
    expect(res.electricityEmissionsAvoidedKgCo2).toBeCloseTo(187180.7778, 4);
    expect(res.transportEmissionsAvoidedKgCo2e).toBeCloseTo(55883.146542, 6);
    expect(res.totalEmissionsAvoidedKgCo2e).toBeCloseTo(243063.924342, 6);
    expect(res.projectedCombinedEmissionsKgCo2e).toBeCloseTo(1092949.037498, 6);
    expect(res.overallReductionPct).toBeCloseTo(18.193231, 5);
    expect(res.projectedRecyclingRatePct).toBeCloseTo(66.42450258, 6);
    expect(res.organicDiversion.enabled).toBe(false);
    expect(res.organicDiversion.separatelyModeledSavingsKgCo2e).toBeNull();
    // Baseline remains strictly immutable
    expect(JSON.stringify(snapshot.electricity.totalConsumptionKwh)).toBe(baselineCopy);
  });

  it('handles zero inputs, max clamps, 100% recycling cap, building targeting, and bus non-zero emissions', () => {
    const zero = evaluateScenario(snapshot, registry, DEFAULT_SCENARIO_INPUTS, 8);
    expect(zero.totalEmissionsAvoidedKgCo2e).toBeCloseTo(0, 6);
    expect(zero.overallReductionPct).toBeCloseTo(0, 6);

    const maxClamped = evaluateScenario(
      snapshot,
      registry,
      {
        ...DEFAULT_SCENARIO_INPUTS,
        electricityReductionPct: 99,
        greenCommutingShiftPct: 99,
        recyclingIncreasePct: 80,
        commuteShiftTarget: 'M01', // College bus = 46 g/p-km (NOT zero!)
      },
      8,
    );
    expect(maxClamped.inputs.electricityReductionPct).toBe(50);
    expect(maxClamped.inputs.greenCommutingShiftPct).toBe(60);
    expect(maxClamped.recyclingRateCappedAt100).toBe(true);
    expect(maxClamped.projectedRecyclingRatePct).toBe(100);
    // Bus shift saves less than bicycle shift for the same 60% shift
    const bikeShift = evaluateScenario(
      snapshot,
      registry,
      {
        ...DEFAULT_SCENARIO_INPUTS,
        greenCommutingShiftPct: 60,
        commuteShiftTarget: 'M05',
      },
      8,
    );
    expect(maxClamped.transportEmissionsAvoidedKgCo2e!).toBeLessThan(
      bikeShift.transportEmissionsAvoidedKgCo2e!,
    );

    // Building-targeted electricity reduction applies ONLY to selected building B08
    const b08 = snapshot.electricity.byBuilding.find((b) => b.buildingId === 'B08')!;
    const b08Only = evaluateScenario(
      snapshot,
      registry,
      {
        ...DEFAULT_SCENARIO_INPUTS,
        electricityReductionPct: 20,
        electricityTargetBuildingIds: ['B08'],
      },
      8,
    );
    expect(b08Only.electricitySavedKwh).toBeCloseTo(b08.consumptionKwh * 0.2, 4);

    // Impossible organic diversion (> available organic waste)
    const impossible = evaluateScenario(
      snapshot,
      registry,
      {
        ...DEFAULT_SCENARIO_INPUTS,
        organicDiversion: {
          enabled: true,
          divertedFromLandfillToCompostKg: snapshot.waste.organicWasteKg + 50,
        },
      },
      8,
    );
    expect(impossible.organicDiversion.valid).toBe(false);
    expect(impossible.organicDiversion.separatelyModeledSavingsKgCo2e).toBeNull();
  });

  it('supports custom mixed commute targets and separate valid organic diversion savings', () => {
    const custom = evaluateScenario(
      snapshot,
      registry,
      {
        ...DEFAULT_SCENARIO_INPUTS,
        greenCommutingShiftPct: 20,
        commuteShiftTarget: 'custom',
        customTargetMix: {
          collegeBusPct: 50,
          publicBusPct: 0,
          bicyclePct: 50,
          walkingPct: 0,
        },
        organicDiversion: {
          enabled: true,
          divertedFromLandfillToCompostKg: 100,
        },
      },
      8,
    );
    expect(custom.targetMixWeights.M01).toBeCloseTo(0.5, 6);
    expect(custom.targetMixWeights.M05).toBeCloseTo(0.5, 6);
    expect(custom.organicDiversion.valid).toBe(true);
    expect(custom.organicDiversion.separatelyModeledSavingsKgCo2e).toBeCloseTo(
      100 * (1.29 - 0.32),
      6,
    );
    // Separately modeled organic savings are NOT silently subtracted from baseline/projected footprint
    expect(custom.totalEmissionsAvoidedKgCo2e).toBeCloseTo(
      custom.transportEmissionsAvoidedKgCo2e!,
      6,
    );
  });

  it('handles unavailable factors and zero activity safely inside evaluateScenario', () => {
    const emptyRegistry = createEmissionFactorRegistry([]);
    const zeroSnap = computeCampusSnapshot(
      { ...bundle, electricity: [], transportation: [], waste: [] },
      emptyRegistry,
      DEFAULT_FILTERS,
    );
    const res = evaluateScenario(zeroSnap, emptyRegistry, DEFAULT_SCENARIO_INPUTS, 8);
    expect(res.baselineElectricityKwh).toBe(0);
    expect(res.projectedRecyclingRatePct).toBe(0);
    expect(Number.isNaN(res.projectedElectricityKwh)).toBe(false);
  });

  it('computes optional organic waste treatment emissions only when explicitly enabled and within bounds', () => {
    const validOrganic = computeCampusSnapshot(
      bundle,
      registry,
      DEFAULT_FILTERS,
      {
        enabled: true,
        compostedOrganicKg: 100,
        landfilledOrganicKg: 50,
      },
    );
    expect(validOrganic.wasteIncluded).toBe(true);
    expect(validOrganic.organicWasteEmissionsKgCo2e).toBeCloseTo(
      100 * 0.32 + 50 * 1.29,
      6,
    );

    const overflowOrganic = computeCampusSnapshot(
      bundle,
      registry,
      DEFAULT_FILTERS,
      {
        enabled: true,
        compostedOrganicKg: validOrganic.waste.organicWasteKg + 100,
        landfilledOrganicKg: 0,
      },
    );
    expect(overflowOrganic.waste.organicTreatment.exceedsAvailableOrganic).toBe(true);
    expect(overflowOrganic.organicWasteEmissionsKgCo2e).toBeNull();
  });
});

describe('Phase 2 Edge Cases & Data Validation', () => {
  it('never parses "False" as boolean true', () => {
    expect(parseStrictBoolean('False')).toBe(false);
    expect(parseStrictBoolean('false')).toBe(false);
    expect(parseStrictBoolean('True')).toBe(true);
    expect(parseStrictBoolean('maybe')).toBeNull();
  });

  it('handles UTF-8 BOM and leading blank lines in emission factors CSV', () => {
    const csv = `\uFEFF\r\n\r\nfactor_id,category,applicable_item,factor_value,factor_unit,calculation_formula,scope_boundary,source_name,source_year,source_url,usage_note\r\nEF001,Electricity,Grid,0.675,kg CO2 per kWh,x,s,src,2026,,note\r\n`;
    const res = parseAndValidateEmissionFactors(csv);
    expect(res.records).toHaveLength(1);
    expect(res.hadLeadingBlankLine).toBe(true);
    expect(res.summary.invalidRecords).toBe(0);
  });

  it('converts gram-based transport factors to kg accurately', () => {
    const res = parseAndValidateEmissionFactors(
      `factor_id,category,applicable_item,factor_value,factor_unit,calculation_formula,scope_boundary,source_name,source_year,source_url,usage_note\nEF002,Transportation,College Bus,46,g CO2e per passenger-km,x,s,src,2023,,note\n`,
    );
    const registry = createEmissionFactorRegistry(res.records);
    expect(registry.applyTransportFactorKg('M01', 1000)).toBeCloseTo(46, 6);
  });

  it('flags invalid numeric input, negative values, and duplicate keys without silently hiding them', () => {
    const badElecCsv = [
      'date,year,month_number,month_name,day_of_week,is_weekend,building_id,building_name,building_type,electricity_consumption_kwh,estimated_daily_occupancy,data_status',
      '2027-01-01,2027,1,January,Friday,False,B01,Block A,Academic,100,50,SYNTHETIC_DEMONSTRATION',
      '2027-01-01,2027,1,January,Friday,False,B01,Block A,Academic,120,50,SYNTHETIC_DEMONSTRATION',
      '2027-01-02,2027,1,January,Saturday,True,B01,Block A,Academic,-10,20,SYNTHETIC_DEMONSTRATION',
      '2027-01-03,2027,1,January,Sunday,True,B01,Block A,Academic,not_a_num,20,SYNTHETIC_DEMONSTRATION',
    ].join('\n');

    const res = parseAndValidateElectricity(badElecCsv);
    expect(res.records).toHaveLength(1);
    expect(res.summary.duplicateRecords).toBe(1);
    expect(res.summary.invalidRecords).toBe(2);
    expect(res.summary.negativeValueCount).toBe(1);
  });

  it('handles zero waste and zero occupancy safely with no NaN or Infinity', () => {
    const factorRes = parseAndValidateEmissionFactors(
      `factor_id,category,applicable_item,factor_value,factor_unit,calculation_formula,scope_boundary,source_name,source_year,source_url,usage_note\nEF001,Electricity,Grid,0.675,kg CO2 per kWh,x,s,src,2026,,note\n`,
    );
    const registry = createEmissionFactorRegistry(factorRes.records);

    const elec = calculateElectricitySummary(
      [
        {
          date: '2027-01-01',
          year: 2027,
          monthNumber: 1,
          monthName: 'January',
          dayOfWeek: 'Friday',
          isWeekend: false,
          buildingId: 'B01',
          buildingName: 'Block A',
          buildingType: 'Academic',
          electricityConsumptionKwh: 100,
          estimatedDailyOccupancy: 0,
          dataStatus: 'SYNTHETIC_DEMONSTRATION',
        },
      ],
      registry,
    );
    expect(elec.kwhPerOccupiedPersonDay).toBeNull();
    expect(Number.isNaN(elec.totalConsumptionKwh)).toBe(false);

    const waste = calculateWasteSummary(
      [
        {
          date: '2027-01-01',
          year: 2027,
          monthNumber: 1,
          monthName: 'January',
          dayOfWeek: 'Friday',
          isWeekend: false,
          isIllustrativeHoliday: false,
          locationId: 'W01',
          campusLocation: 'Block A',
          wasteCategory: 'Paper',
          totalWasteKg: 0,
          recycledWasteKg: 0,
          unrecycledWasteKg: 0,
          recyclingRatePercent: 0,
          dataStatus: 'SYNTHETIC_DEMONSTRATION',
        },
      ],
      2000,
      registry,
    );
    expect(waste.overallRecyclingRatePct).toBe(0);
    expect(Number.isFinite(waste.overallRecyclingRatePct)).toBe(true);
  });

  it('returns null emissions when a required factor is missing', () => {
    const emptyRegistry = createEmissionFactorRegistry([]);
    const transport = calculateTransportationSummary(
      [
        {
          date: '2027-01-01',
          year: 2027,
          monthNumber: 1,
          monthName: 'January',
          dayOfWeek: 'Friday',
          isWeekend: false,
          isIllustrativeHoliday: false,
          modeId: 'M01',
          transportMode: 'College Bus',
          modeCategory: 'Motorised - shared',
          studentsEnrolledInMode: 650,
          dailyStudentCommuters: 500,
          averageOneWayDistanceKm: 10,
          journeysPerStudentPerDay: 2,
          averageVehicleOccupancy: 35,
          dailyPassengerKm: 10000,
          dataStatus: 'SYNTHETIC_DEMONSTRATION',
        },
      ],
      emptyRegistry,
    );
    expect(transport.hasMissingFactor).toBe(true);
    expect(transport.totalEmissionsKgCo2e).toBeNull();
  });

  it('flags inconsistent population across dates', () => {
    const pop = validateCampusPopulation([
      {
        date: '2027-01-01',
        year: 2027,
        monthNumber: 1,
        monthName: 'January',
        dayOfWeek: 'Friday',
        isWeekend: false,
        isIllustrativeHoliday: false,
        modeId: 'M01',
        transportMode: 'College Bus',
        modeCategory: 'Motorised - shared',
        studentsEnrolledInMode: 650,
        dailyStudentCommuters: 500,
        averageOneWayDistanceKm: 10,
        journeysPerStudentPerDay: 2,
        averageVehicleOccupancy: 35,
        dailyPassengerKm: 10000,
        dataStatus: 'SYNTHETIC_DEMONSTRATION',
      },
      {
        date: '2027-01-02',
        year: 2027,
        monthNumber: 1,
        monthName: 'January',
        dayOfWeek: 'Saturday',
        isWeekend: true,
        isIllustrativeHoliday: false,
        modeId: 'M01',
        transportMode: 'College Bus',
        modeCategory: 'Motorised - shared',
        studentsEnrolledInMode: 700,
        dailyStudentCommuters: 100,
        averageOneWayDistanceKm: 10,
        journeysPerStudentPerDay: 2,
        averageVehicleOccupancy: 35,
        dailyPassengerKm: 2000,
        dataStatus: 'SYNTHETIC_DEMONSTRATION',
      },
    ]);
    expect(pop.consistentAcrossDates).toBe(false);
    expect(pop.valuesObserved).toEqual([650, 700]);
  });

  it('parses waste balance warnings gracefully', () => {
    const wasteCsv = [
      'date,year,month_number,month_name,day_of_week,is_weekend,is_illustrative_holiday,location_id,campus_location,waste_category,total_waste_kg,recycled_waste_kg,unrecycled_waste_kg,recycling_rate_percent,data_status',
      '2027-01-01,2027,1,January,Friday,False,False,W01,Block A,Paper,10,4,5,40,SYNTHETIC_DEMONSTRATION',
    ].join('\n');
    const res = parseAndValidateWaste(wasteCsv);
    expect(res.summary.warnings.some((w) => w.includes('balance tolerance'))).toBe(true);
  });
});
