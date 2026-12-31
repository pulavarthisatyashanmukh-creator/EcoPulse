import { ALLOWED_FACTOR_UNITS } from './datasetValidationService';
import type {
  DataQualityReport,
  DatasetQualitySummary,
  EmissionFactorRecord,
  TransportationRecord,
} from '@/types';

export interface PopulationValidationResult {
  validatedEnrolledPopulation: number | null;
  consistentAcrossDates: boolean;
  valuesObserved: number[];
}

/**
 * Validates enrolled student population by summing students_enrolled_in_mode
 * across distinct modes for each date — NEVER summing across 365 days.
 */
export function validateCampusPopulation(
  transportation: TransportationRecord[],
): PopulationValidationResult {
  const byDate = new Map<string, Map<string, number>>();

  for (const row of transportation) {
    let modeMap = byDate.get(row.date);
    if (!modeMap) {
      modeMap = new Map();
      byDate.set(row.date, modeMap);
    }
    modeMap.set(row.modeId, row.studentsEnrolledInMode);
  }

  const dailyTotals = new Set<number>();
  for (const modeMap of byDate.values()) {
    let sum = 0;
    for (const val of modeMap.values()) {
      sum += val;
    }
    dailyTotals.add(sum);
  }

  const valuesObserved = [...dailyTotals].sort((a, b) => a - b);
  const consistentAcrossDates = valuesObserved.length === 1;

  return {
    validatedEnrolledPopulation:
      valuesObserved.length === 1 ? valuesObserved[0] : valuesObserved[0] ?? null,
    consistentAcrossDates,
    valuesObserved,
  };
}

export function buildDataQualityReport(input: {
  electricity: DatasetQualitySummary;
  transportation: DatasetQualitySummary;
  waste: DatasetQualitySummary;
  emissionFactors: DatasetQualitySummary;
  factors: EmissionFactorRecord[];
  transportationRecords: TransportationRecord[];
  hasLeadingBlankLineInFactors: boolean;
}): DataQualityReport {
  const pop = validateCampusPopulation(input.transportationRecords);

  const invalidFactorUnits = input.factors
    .filter((f) => !ALLOWED_FACTOR_UNITS.has(f.factorUnit))
    .map((f) => `${f.factorId}: ${f.factorUnit}`);

  const unassignedEmissionFactors = input.factors
    .filter((f) => f.status === 'NOT_ASSIGNED')
    .map((f) => `${f.factorId} (${f.applicableItem})`);

  const unsupportedCalculations = [
    'Paper, Plastic, Glass, Metal, and Other / Mixed waste CO2e (EF010–EF014 are NOT_ASSIGNED).',
    'Default organic waste CO2e without explicit user composting vs. landfilling split assumptions.',
    'Actual campus electricity tariff cost (no tariff column exists in dataset; illustrative INR 8/kWh assumption used).',
  ];

  const coverageWarnings: string[] = [];
  if (input.hasLeadingBlankLineInFactors) {
    coverageWarnings.push(
      'campus_emission_factors_assumptions.csv contained a leading blank line (stripped cleanly during parse).',
    );
  }
  if (!pop.consistentAcrossDates && pop.valuesObserved.length > 1) {
    coverageWarnings.push(
      `Enrolled student population varies across dates: ${pop.valuesObserved.join(', ')}.`,
    );
  }
  if (input.emissionFactors.missingValues > 0) {
    coverageWarnings.push(
      `Emission factor file has ${input.emissionFactors.missingValues} empty cell(s) (expected blank source_url for local assumptions & unassigned factors).`,
    );
  }
  coverageWarnings.push(
    'All activity records represent acknowledged synthetic demonstration data for calendar year 2027 (not measured ANITS campus records).',
  );

  const summaries = [
    input.electricity,
    input.transportation,
    input.waste,
    input.emissionFactors,
  ];

  const totalRecordsLoaded = summaries.reduce((acc, s) => acc + s.totalRowsLoaded, 0);
  const totalValidRecords = summaries.reduce((acc, s) => acc + s.validRecords, 0);
  const totalInvalidRecords = summaries.reduce((acc, s) => acc + s.invalidRecords, 0);
  const totalMissingValues = summaries.reduce((acc, s) => acc + s.missingValues, 0);
  const totalDuplicateRecords = summaries.reduce((acc, s) => acc + s.duplicateRecords, 0);

  let overallStatus: DataQualityReport['overallStatus'] = 'VALID';
  if (totalInvalidRecords > 0 || totalDuplicateRecords > 0 || invalidFactorUnits.length > 0) {
    overallStatus = 'ERRORS';
  } else if (
    unassignedEmissionFactors.length > 0 ||
    coverageWarnings.length > 0 ||
    summaries.some((s) => s.warnings.length > 0)
  ) {
    overallStatus = 'WARNINGS';
  }

  return {
    generatedAt: new Date().toISOString(),
    overallStatus,
    datasets: {
      electricity: input.electricity,
      transportation: input.transportation,
      waste: input.waste,
      emissionFactors: input.emissionFactors,
    },
    totalRecordsLoaded,
    totalValidRecords,
    totalInvalidRecords,
    totalMissingValues,
    totalDuplicateRecords,
    invalidFactorUnits,
    unassignedEmissionFactors,
    unsupportedCalculations,
    coverageWarnings,
    validatedEnrolledPopulation: pop.validatedEnrolledPopulation,
    populationConsistentAcrossDates: pop.consistentAcrossDates,
    populationValuesObserved: pop.valuesObserved,
    hasLeadingBlankLineInFactors: input.hasLeadingBlankLineInFactors,
  };
}
