import type { QuantifiedFootprintSummary } from './aggregationService';
import type { EmissionFactorRegistry } from '@/services/emissionFactorService';

export interface SensitivityFactorImpact {
  factorId: string;
  label: string;
  category: 'Electricity' | 'Transportation' | 'Waste';
  currentFactorValue: number;
  factorUnit: string;
  lowerFactorValue: number;
  upperFactorValue: number;
  lowerTotalKgCo2e: number;
  upperTotalKgCo2e: number;
  deltaFromCurrentKgCo2e: number;
  shareOfCurrentPct: number;
}

export interface SensitivityAnalysisResult {
  sensitivityPct: number;
  isIllustrativeOnly: true;
  disclaimer: string;
  currentEstimateKgCo2e: number | null;
  lowerEstimateKgCo2e: number | null;
  upperEstimateKgCo2e: number | null;
  absoluteVariationKgCo2e: number | null;
  percentageVariationPct: number | null;
  mostInfluentialFactor: SensitivityFactorImpact | null;
  rankedFactorImpacts: SensitivityFactorImpact[];
  excludedFactorsNote: string;
}

/**
 * Pure illustrative ±X% sensitivity calculation over positive ASSIGNED factors.
 * - Never modifies permanent factor overrides.
 * - Never alters NOT_ASSIGNED factors (EF010–EF014).
 * - Never converts zero operational factors (EF006/EF007) into invented lifecycle estimates.
 * - Never described as a statistical confidence interval or ML prediction.
 */
export function runSensitivityAnalysis(
  snapshot: QuantifiedFootprintSummary,
  registry: EmissionFactorRegistry,
  rawSensitivityPct: number,
): SensitivityAnalysisResult {
  const sensitivityPct = Math.max(
    0,
    Math.min(50, Number.isFinite(rawSensitivityPct) ? rawSensitivityPct : 10),
  );
  const ratio = sensitivityPct / 100;

  const currentEstimate = snapshot.totalQuantifiedEmissionsKgCo2eEstimate;
  if (currentEstimate === null || !Number.isFinite(currentEstimate)) {
    return {
      sensitivityPct,
      isIllustrativeOnly: true,
      disclaimer:
        'Illustrative sensitivity scenario only — not a published uncertainty bound, statistical confidence interval, or machine learning prediction.',
      currentEstimateKgCo2e: null,
      lowerEstimateKgCo2e: null,
      upperEstimateKgCo2e: null,
      absoluteVariationKgCo2e: null,
      percentageVariationPct: null,
      mostInfluentialFactor: null,
      rankedFactorImpacts: [],
      excludedFactorsNote:
        'EF006–EF007 (zero operational) and EF010–EF014 (NOT_ASSIGNED) are excluded from sensitivity variation.',
    };
  }

  const rankedFactorImpacts: SensitivityFactorImpact[] = [];

  // EF001 — Electricity
  const ef001 = registry.getFactor('EF001');
  if (
    ef001 &&
    ef001.status === 'ASSIGNED' &&
    ef001.factorValue !== null &&
    ef001.factorValue > 0 &&
    snapshot.electricityEmissionsKgCo2 !== null
  ) {
    const elecEmissions = snapshot.electricityEmissionsKgCo2;
    const delta = elecEmissions * ratio;
    rankedFactorImpacts.push({
      factorId: 'EF001',
      label: 'Campus Grid Electricity',
      category: 'Electricity',
      currentFactorValue: ef001.factorValue,
      factorUnit: ef001.factorUnit,
      lowerFactorValue: ef001.factorValue * (1 - ratio),
      upperFactorValue: ef001.factorValue * (1 + ratio),
      lowerTotalKgCo2e: currentEstimate - delta,
      upperTotalKgCo2e: currentEstimate + delta,
      deltaFromCurrentKgCo2e: delta,
      shareOfCurrentPct: currentEstimate > 0 ? (delta / currentEstimate) * 100 : 0,
    });
  }

  // Positive assigned Transportation factors (EF002–EF005; excludes zero EF006/EF007)
  for (const mode of snapshot.transportation.byMode) {
    if (!mode.factorId || mode.totalEmissionsKgCo2e === null || mode.totalEmissionsKgCo2e <= 0) {
      continue;
    }
    const factor = registry.getFactor(mode.factorId);
    if (!factor || factor.status !== 'ASSIGNED' || factor.factorValue === null || factor.factorValue <= 0) {
      continue;
    }
    const delta = mode.totalEmissionsKgCo2e * ratio;
    rankedFactorImpacts.push({
      factorId: mode.factorId,
      label: mode.transportMode,
      category: 'Transportation',
      currentFactorValue: factor.factorValue,
      factorUnit: factor.factorUnit,
      lowerFactorValue: factor.factorValue * (1 - ratio),
      upperFactorValue: factor.factorValue * (1 + ratio),
      lowerTotalKgCo2e: currentEstimate - delta,
      upperTotalKgCo2e: currentEstimate + delta,
      deltaFromCurrentKgCo2e: delta,
      shareOfCurrentPct: currentEstimate > 0 ? (delta / currentEstimate) * 100 : 0,
    });
  }

  rankedFactorImpacts.sort((a, b) => b.deltaFromCurrentKgCo2e - a.deltaFromCurrentKgCo2e);

  const combinedDelta = rankedFactorImpacts.reduce(
    (acc, item) => acc + item.deltaFromCurrentKgCo2e,
    0,
  );
  const lowerEstimateKgCo2e = Math.max(0, currentEstimate - combinedDelta);
  const upperEstimateKgCo2e = currentEstimate + combinedDelta;

  return {
    sensitivityPct,
    isIllustrativeOnly: true,
    disclaimer:
      'Illustrative sensitivity scenario only — not published uncertainty data, a statistical confidence interval, or a machine learning prediction.',
    currentEstimateKgCo2e: currentEstimate,
    lowerEstimateKgCo2e,
    upperEstimateKgCo2e,
    absoluteVariationKgCo2e: combinedDelta,
    percentageVariationPct:
      currentEstimate > 0 ? (combinedDelta / currentEstimate) * 100 : null,
    mostInfluentialFactor: rankedFactorImpacts[0] ?? null,
    rankedFactorImpacts,
    excludedFactorsNote:
      'Zero operational factors (EF006 Bicycle, EF007 Walking) and unassigned waste factors (EF010–EF014) are intentionally NOT varied.',
  };
}
