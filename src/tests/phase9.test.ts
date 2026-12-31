import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FILTERS,
  DEFAULT_SCENARIO_INPUTS,
  computeCampusSnapshot,
  evaluateScenario,
} from '@/calculations';
import { COMPETITION_DEMO_PRESETS } from '@/data/demoPresets';
import { DEFAULT_INTERVENTION_CATALOG } from '@/data/interventionAssumptions';
import {
  DEFAULT_PLANNING_CONSTRAINTS,
  runBudgetOptimization,
  runTargetOptimization,
} from '@/optimization';
import {
  computeTargetGapAnalysis,
  generateSmartRecommendations,
} from '@/recommendations';
import {
  PDF_DISCLOSURE_STATEMENT,
  buildDatasetBundleFromRawCsv,
  buildReportPreview,
  createEmissionFactorRegistry,
  formatPdfInr,
  formatPdfNum,
  generateSustainabilityPdf,
  getReportFileName,
  type ReportSnapshotPayload,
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

const registry = createEmissionFactorRegistry(bundle.emissionFactors, {});
const snapshot = computeCampusSnapshot(bundle, registry, DEFAULT_FILTERS);

function buildTestPayload(): ReportSnapshotPayload {
  const scenario = evaluateScenario(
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
  const targetResult = runTargetOptimization(
    snapshot,
    registry,
    30,
    DEFAULT_PLANNING_CONSTRAINTS,
    8,
    1,
  );
  const budgetResult = runBudgetOptimization({
    snapshot,
    registry,
    catalog: DEFAULT_INTERVENTION_CATALOG,
    availableBudgetInr: 200000,
    objective: 'max-carbon',
    constraints: { requiredIds: [], excludedIds: [], categoryFilter: 'all' },
    tariffInrPerKwh: 8,
    targetReductionPct: 30,
  });
  const gapAnalysis = computeTargetGapAnalysis({
    reportingPeriod: snapshot.periodLabel,
    desiredTargetPct: 30,
    targetResult,
    budgetResult,
  });
  const recommendations = generateSmartRecommendations({
    snapshot,
    registry,
    qualityReport: bundle.qualityReport,
    catalog: DEFAULT_INTERVENTION_CATALOG,
    tariffInrPerKwh: 8,
    targetReductionPct: 30,
    datasetVersion: 1,
  });

  return {
    campusName: 'Demo Campus — 2027',
    reportingPeriod: snapshot.periodLabel,
    generatedAt: '2027-01-15T10:30:00.000Z',
    tariffInrPerKwh: 8,
    snapshot,
    scenario,
    targetResult,
    budgetResult,
    gapAnalysis,
    recommendations,
    trackedActions: [
      {
        recommendationId: recommendations[0]?.id ?? 'rec-test',
        title: recommendations[0]?.title ?? 'Test Action',
        category: 'electricity',
        status: 'Planned',
        department: 'Electrical Maintenance',
        stage: 'immediate',
        plannedStartDate: '2027-02-01',
        targetCompletionDate: '2027-02-28',
        notes: 'Phase 9 PDF test row',
        updatedAt: '2027-01-15T10:30:00.000Z',
        linkedInterventionIds: [],
        datasetVersion: 1,
      },
    ],
    registry,
    hasCustomDatasets: false,
    hasUserOverrides: false,
  };
}

describe('Phase 9 — PDF Report Service, Demo Mode Presets & Final Regression', () => {
  it('formats PDF INR values in ASCII without ₹ glyph and handles invalid inputs', () => {
    expect(formatPdfInr(200000)).toBe('INR 2,00,000');
    expect(formatPdfInr(1234567)).toBe('INR 12,34,567');
    expect(formatPdfInr(null)).toBe('N/A');
    expect(formatPdfInr(Number.NaN)).toBe('N/A');
    expect(formatPdfInr(200000)).not.toContain('₹');
    expect(formatPdfNum(1336.0129, 2)).toBe('1,336.01');
    expect(formatPdfNum(undefined)).toBe('N/A');
  });

  it('generates clean, filesystem-safe PDF filenames', () => {
    expect(getReportFileName('executive', 'Full Year 2027', '2027-01-15T10:30:00.000Z')).toBe(
      'ecopulse-full-year-2027-executive-summary-2027-01-15.pdf',
    );
    expect(getReportFileName('complete', 'Q1 2027 (Jan–Mar)', '2027-04-01T00:00:00.000Z')).toBe(
      'ecopulse-q1-2027-jan-mar-complete-audit-2027-04-01.pdf',
    );
  });

  it('builds Executive and Complete report previews with mandatory disclosures', () => {
    const payload = buildTestPayload();
    const execPreview = buildReportPreview(payload, 'executive');
    const fullPreview = buildReportPreview(payload, 'complete');

    expect(execPreview.variant).toBe('executive');
    expect(fullPreview.variant).toBe('complete');
    expect(execPreview.disclosure).toBe(PDF_DISCLOSURE_STATEMENT);
    expect(fullPreview.sections.length).toBeGreaterThan(execPreview.sections.length);
    expect(execPreview.headlineMetrics.some((m) => m.value.includes('1,336.01'))).toBe(true);
    expect(execPreview.headlineMetrics.some((m) => m.value.includes('46.42%'))).toBe(true);
  });

  it('generates valid Executive Summary and Complete Audit PDFs in memory', async () => {
    const payload = buildTestPayload();
    const execPdf = await generateSustainabilityPdf(payload, 'executive', { saveFile: false });
    const fullPdf = await generateSustainabilityPdf(payload, 'complete', { saveFile: false });

    expect(execPdf.pageCount).toBeGreaterThanOrEqual(1);
    expect(execPdf.byteLength).toBeGreaterThan(1500);
    expect(execPdf.fileName).toContain('executive-summary');

    expect(fullPdf.pageCount).toBeGreaterThan(execPdf.pageCount);
    expect(fullPdf.byteLength).toBeGreaterThan(execPdf.byteLength);
    expect(fullPdf.fileName).toContain('complete-audit');
  });

  it('defines 7 isolated sequential competition demo presets covering all key stories', () => {
    expect(COMPETITION_DEMO_PRESETS).toHaveLength(7);
    expect(COMPETITION_DEMO_PRESETS.map((p) => p.stepNumber)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(COMPETITION_DEMO_PRESETS[0].targetModule).toBe('overview');
    expect(COMPETITION_DEMO_PRESETS[1].scenarioInputs?.electricityReductionPct).toBe(20);
    expect(COMPETITION_DEMO_PRESETS[1].scenarioInputs?.greenCommutingShiftPct).toBe(30);
    expect(COMPETITION_DEMO_PRESETS[1].scenarioInputs?.recyclingIncreasePct).toBe(20);
    expect(COMPETITION_DEMO_PRESETS[2].targetReductionPct).toBe(30);
    expect(COMPETITION_DEMO_PRESETS[3].targetReductionPct).toBe(60);
    expect(COMPETITION_DEMO_PRESETS[4].budgetInr).toBe(200000);
    expect(COMPETITION_DEMO_PRESETS[5].targetModule).toBe('smart-recommendations');
    expect(COMPETITION_DEMO_PRESETS[6].targetModule).toBe('assumptions-reports');
  });

  it('preserves Phase 2–8 exact reference baseline and optimization regressions', () => {
    const payload = buildTestPayload();
    expect(payload.snapshot.electricity.totalConsumptionKwh).toBeCloseTo(1386524.28, 2);
    expect(payload.snapshot.electricityEmissionsKgCo2).toBeCloseTo(935903.889, 3);
    expect(payload.snapshot.transportationEmissionsKgCo2e).toBeCloseTo(400109.07284, 5);
    expect(payload.snapshot.totalQuantifiedEmissionsKgCo2eEstimate).toBeCloseTo(1336012.96184, 5);
    expect(payload.snapshot.waste.overallRecyclingRatePct).toBeCloseTo(46.42450258, 4);
    expect(payload.snapshot.organicWasteEmissionsKgCo2e).toBeNull();

    expect(payload.scenario.totalEmissionsAvoidedKgCo2e).toBeCloseTo(243063.924342, 4);
    expect(payload.scenario.overallReductionPct).toBeCloseTo(18.193231, 4);
    expect(payload.scenario.projectedRecyclingRatePct).toBeCloseTo(66.42450258, 4);

    expect(payload.budgetResult.selectedPortfolio?.totalCostInr).toBe(200000);
    expect(payload.budgetResult.selectedPortfolio?.totalQuantifiedSavingsKgCo2e).toBeCloseTo(127950.66, 1);

    expect(payload.gapAnalysis.classification).toBe('CATALOG_LIMITATION');
    expect(payload.gapAnalysis.minimumRequiredBudgetInr).toBeNull();
  });
});
