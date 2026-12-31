/**
 * PHASE 2 CSV INGESTION & VALIDATION SERVICE (PapaParse + Zod)
 * ---------------------------------------------------------------------------
 * Placeholder service boundary for loading bundled synthetic datasets and
 * validating user-uploaded CSV files against strict Zod schemas.
 */

export interface CsvServiceStatus {
  implemented: false;
  supportedLibraries: readonly ['papaparse', 'zod'];
  plannedPhase: 'Phase 2';
}

export function getCsvServiceStatus(): CsvServiceStatus {
  return {
    implemented: false,
    supportedLibraries: ['papaparse', 'zod'],
    plannedPhase: 'Phase 2',
  };
}
