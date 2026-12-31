import { buildDataQualityReport } from './dataQualityService';
import {
  parseAndValidateElectricity,
  parseAndValidateEmissionFactors,
  parseAndValidateTransportation,
  parseAndValidateWaste,
} from './datasetValidationService';
import type { LoadedDatasetBundle } from '@/types';

export const CANONICAL_DATASET_FILENAMES = {
  electricity: 'campus_electricity_2027.csv',
  transportation: 'campus_transportation_2027.csv',
  waste: 'campus_waste_recycling_2027.csv',
  emissionFactors: 'campus_emission_factors_assumptions.csv',
} as const;

let cachedBundle: LoadedDatasetBundle | null = null;
let inflightLoad: Promise<LoadedDatasetBundle> | null = null;

/**
 * Pure parser entrypoint usable both in browser and in Vitest/Node without fetch.
 */
export function buildDatasetBundleFromRawCsv(raw: {
  electricityCsv: string;
  transportationCsv: string;
  wasteCsv: string;
  emissionFactorsCsv: string;
}): LoadedDatasetBundle {
  const electricityRes = parseAndValidateElectricity(
    raw.electricityCsv,
    CANONICAL_DATASET_FILENAMES.electricity,
  );
  const transportationRes = parseAndValidateTransportation(
    raw.transportationCsv,
    CANONICAL_DATASET_FILENAMES.transportation,
  );
  const wasteRes = parseAndValidateWaste(
    raw.wasteCsv,
    CANONICAL_DATASET_FILENAMES.waste,
  );
  const factorsRes = parseAndValidateEmissionFactors(
    raw.emissionFactorsCsv,
    CANONICAL_DATASET_FILENAMES.emissionFactors,
  );

  const qualityReport = buildDataQualityReport({
    electricity: electricityRes.summary,
    transportation: transportationRes.summary,
    waste: wasteRes.summary,
    emissionFactors: factorsRes.summary,
    factors: factorsRes.records,
    transportationRecords: transportationRes.records,
    hasLeadingBlankLineInFactors: Boolean(factorsRes.hadLeadingBlankLine),
  });

  return {
    electricity: electricityRes.records,
    transportation: transportationRes.records,
    waste: wasteRes.records,
    emissionFactors: factorsRes.records,
    qualityReport,
  };
}

async function fetchCsvText(fileName: string): Promise<string> {
  const baseUrl = import.meta.env.BASE_URL ?? '/';
  const url = `${baseUrl}data/${fileName}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(
      `Failed to load dataset "${fileName}" (HTTP ${response.status}). Ensure scripts/sync-datasets.mjs has populated public/data.`,
    );
  }
  return response.text();
}

/**
 * Fetches, parses, and validates all four canonical 2027 CSV datasets ONCE.
 * Subsequent callers reuse the in-memory bundle so slider/filter updates never
 * re-fetch or re-parse raw CSV files.
 */
export async function loadCanonicalDatasets(
  forceReload = false,
): Promise<LoadedDatasetBundle> {
  if (!forceReload && cachedBundle) {
    return cachedBundle;
  }
  if (!forceReload && inflightLoad) {
    return inflightLoad;
  }

  inflightLoad = (async () => {
    const [electricityCsv, transportationCsv, wasteCsv, emissionFactorsCsv] =
      await Promise.all([
        fetchCsvText(CANONICAL_DATASET_FILENAMES.electricity),
        fetchCsvText(CANONICAL_DATASET_FILENAMES.transportation),
        fetchCsvText(CANONICAL_DATASET_FILENAMES.waste),
        fetchCsvText(CANONICAL_DATASET_FILENAMES.emissionFactors),
      ]);

    const bundle = buildDatasetBundleFromRawCsv({
      electricityCsv,
      transportationCsv,
      wasteCsv,
      emissionFactorsCsv,
    });
    cachedBundle = bundle;
    inflightLoad = null;
    return bundle;
  })().catch((err) => {
    inflightLoad = null;
    throw err;
  });

  return inflightLoad;
}
