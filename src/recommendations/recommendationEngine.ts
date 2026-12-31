import { calculatePriorityScore } from './recommendationRanker';
import type {
  CampusDepartment,
  ImplementationStage,
  PriorityWeights,
  SustainabilityRecommendation,
  TrackedAction,
} from './recommendationTypes';
import type { QuantifiedFootprintSummary } from '@/calculations';
import type { InterventionDefinition } from '@/data/interventionAssumptions';
import {
  buildBudgetAggregates,
  evaluateStandaloneIntervention,
} from '@/optimization';
import type { EmissionFactorRegistry } from '@/services/emissionFactorService';
import type { DataQualityReport } from '@/types';
import { formatNumber, formatPercent } from '@/utils';

const CALC_VERSION = 'phase8-v1';

function inferDepartment(
  category: SustainabilityRecommendation['category'],
  interventionId?: string,
): CampusDepartment {
  if (interventionId === 'INT-E05') return 'IT and Computer Laboratories';
  if (interventionId === 'INT-E06') return 'Student Affairs';
  if (interventionId === 'INT-W04') return 'Student Affairs';
  if (category === 'electricity') return 'Electrical Maintenance';
  if (category === 'transportation') return 'Transportation Department';
  if (category === 'waste') return 'Housekeeping and Waste Management';
  return 'Sustainability Committee';
}

function inferStage(duration: string, isInvestigation = false): ImplementationStage {
  if (isInvestigation) return 'immediate';
  const d = duration.toLowerCase();
  if (d.includes('0–30') || d.includes('immediate')) return 'immediate';
  if (d.includes('1 month') || d.includes('1–2') || d.includes('1–3')) return 'short-term';
  if (d.includes('2–3') || d.includes('2–4') || d.includes('3–6')) return 'medium-term';
  return 'long-term';
}

/**
 * Deterministic rule-based recommendation engine grounded in live datasets,
 * hotspots, data quality diagnostics, and the Phase 7 intervention catalog.
 * Zero random output, zero AI/LLM API calls, zero duplicate IDs.
 */
export function generateSmartRecommendations(input: {
  snapshot: QuantifiedFootprintSummary;
  registry: EmissionFactorRegistry;
  qualityReport: DataQualityReport;
  catalog: readonly InterventionDefinition[];
  tariffInrPerKwh: number;
  targetReductionPct: number;
  datasetVersion: number;
  priorityWeights?: PriorityWeights;
}): SustainabilityRecommendation[] {
  const { snapshot, registry, qualityReport, catalog, datasetVersion } = input;
  const recs: SustainabilityRecommendation[] = [];
  const seenIds = new Set<string>();
  const agg = buildBudgetAggregates(snapshot, input.tariffInrPerKwh);

  const pushUnique = (rec: SustainabilityRecommendation) => {
    if (seenIds.has(rec.id)) return;
    seenIds.add(rec.id);
    recs.push(rec);
  };

  // --- 1. ELECTRICITY DATA-DRIVEN INVESTIGATION RECOMMENDATIONS ---
  if (snapshot.electricity.highestBuilding) {
    const b = snapshot.electricity.highestBuilding;
    const priorityBreakdown = calculatePriorityScore({
      rankingGroup: 'operational-investigation',
      carbonSavingsKgCo2e: null,
      wasteDivertedKg: null,
      costInr: null,
      durationLabel: '0–30 days',
      targetReductionPct: input.targetReductionPct,
      baselineFootprintKgCo2e: snapshot.totalQuantifiedEmissionsKgCo2eEstimate,
      weights: input.priorityWeights,
    });
    pushUnique({
      id: `rec-audit-building-${b.buildingId.toLowerCase()}`,
      title: `Conduct energy audit at ${b.buildingName}`,
      category: 'electricity',
      subcategory: 'Energy Audit',
      rankingGroup: 'operational-investigation',
      domain: 'electricity',
      priority: priorityBreakdown.band,
      priorityScore: priorityBreakdown.totalScore,
      priorityBreakdown,
      summary: `${b.buildingName} consumes ${formatPercent(b.shareOfTotalPct, 1)} of electricity in ${snapshot.periodLabel}.`,
      problemIdentified: 'Highest aggregate electricity demand across campus buildings.',
      supportingEvidence: `${b.buildingName} (${b.buildingType}) recorded ${formatNumber(b.consumptionKwh, 0)} kWh across ${formatNumber(b.occupancyPersonDays, 0)} occupied person-days (${b.kwhPerOccupiedPersonDay !== null ? `${b.kwhPerOccupiedPersonDay.toFixed(2)} kWh/person-day` : 'N/A'}). High total load does not alone imply inefficiency.`,
      relevantMeasurements: [
        `${formatNumber(b.consumptionKwh, 2)} kWh`,
        `${formatPercent(b.shareOfTotalPct, 1)} of campus electricity`,
      ],
      relevantEmissionFactors: ['EF001'],
      recommendedAction: 'Conduct sub-metered walkthrough audit of cooling, water heating, and after-hours plug loads before committing capital.',
      estimatedCostInr: null,
      estimatedAnnualCarbonSavingsKgCo2e: null,
      estimatedElectricitySavingsKwh: null,
      estimatedFinancialSavingsInr: null,
      additionalWasteDiversionKg: null,
      relevantBuildingId: b.buildingId,
      relevantTransportModeId: null,
      relevantWasteCategory: null,
      relevantLocationId: null,
      suggestedDepartment: 'Facilities Management',
      estimatedDuration: '0–30 days',
      suggestedStage: 'immediate',
      dependencies: [],
      applicableInterventionIds: [],
      recommendationReason: 'Triggered because this building represents the largest electricity share in the active period.',
      calculationBoundary: 'Grid electricity CO2 (treated as CO2e) via EF001.',
      dataLimitations: ['Equipment inventory is not included in the CSV; audit required before replacement.'],
      assumptionStatus: 'DATA_DRIVEN',
      sourceDataset: 'campus_electricity_2027.csv',
      datasetVersion,
      calculationVersion: CALC_VERSION,
    });
  }

  // --- 2. QUANTIFIED INTERVENTION RECOMMENDATIONS FROM PHASE 7 CATALOG ---
  for (const item of catalog) {
    const standalone = evaluateStandaloneIntervention(item, agg, registry);
    const isWaste = item.category === 'waste';
    const rankingGroup = isWaste ? 'waste-diversion' : 'quantified-carbon';

    const priorityBreakdown = calculatePriorityScore({
      rankingGroup,
      carbonSavingsKgCo2e: isWaste ? null : standalone.totalQuantifiedSavingsKgCo2e,
      wasteDivertedKg: isWaste ? standalone.wasteDivertedKg : null,
      costInr: item.implementationCostInr,
      durationLabel: item.implementationDuration,
      targetReductionPct: input.targetReductionPct,
      baselineFootprintKgCo2e: snapshot.totalQuantifiedEmissionsKgCo2eEstimate,
      weights: input.priorityWeights,
    });

    const buildingLabel =
      item.eligibleBuildingIds.length > 0
        ? item.eligibleBuildingIds.join(', ')
        : 'All eligible campus blocks';

    pushUnique({
      id: `rec-intervention-${item.id.toLowerCase()}`,
      title: item.name,
      category: item.category,
      subcategory:
        item.category === 'electricity'
          ? 'Efficiency & Controls'
          : item.category === 'transportation'
            ? 'Modal Shift'
            : 'Waste Diversion',
      rankingGroup,
      domain: item.category === 'waste' ? 'recycling' : item.category,
      priority: priorityBreakdown.band,
      priorityScore: priorityBreakdown.totalScore,
      priorityBreakdown,
      summary: item.description,
      problemIdentified:
        item.category === 'electricity'
          ? `Electricity accounts for ${formatNumber(snapshot.electricityEmissionsKgCo2 ?? 0, 0)} kg CO2 in ${snapshot.periodLabel}.`
          : item.category === 'transportation'
            ? `Private commuting accounts for ${formatNumber(snapshot.transportation.modeShiftPotential.privateEmissionsKgCo2e ?? 0, 0)} kg CO2e.`
            : `Campus unrecycled waste totals ${formatNumber(snapshot.waste.totalUnrecycledKg, 1)} kg (${formatPercent(100 - snapshot.waste.overallRecyclingRatePct, 1)} of total mass).`,
      supportingEvidence: isWaste
        ? `Standalone potential: +${formatNumber(standalone.wasteDivertedKg, 1)} kg additional diversion across ${item.eligibleWasteCategories.join(', ')}.`
        : `Standalone potential: ${formatNumber(standalone.totalQuantifiedSavingsKgCo2e, 1)} kg CO2e avoided (${buildingLabel}).`,
      relevantMeasurements: isWaste
        ? [`+${formatNumber(standalone.wasteDivertedKg, 1)} kg waste diverted`]
        : [
            `${formatNumber(standalone.totalQuantifiedSavingsKgCo2e, 1)} kg CO2e avoided (standalone)`,
            ...(standalone.electricitySavedKwh > 0
              ? [`${formatNumber(standalone.electricitySavedKwh, 0)} kWh saved`]
              : []),
          ],
      relevantEmissionFactors:
        item.category === 'electricity'
          ? ['EF001']
          : item.category === 'transportation'
            ? ['EF002', 'EF003', 'EF004', 'EF005', 'EF006', 'EF007']
            : ['EF010–EF014 (NOT_ASSIGNED)'],
      recommendedAction: `Evaluate suitability and obtain quotations before implementing ${item.name.toLowerCase()}.`,
      estimatedCostInr: item.implementationCostInr,
      estimatedAnnualCarbonSavingsKgCo2e: isWaste ? null : standalone.totalQuantifiedSavingsKgCo2e,
      estimatedElectricitySavingsKwh: standalone.electricitySavedKwh > 0 ? standalone.electricitySavedKwh : null,
      estimatedFinancialSavingsInr:
        standalone.grossBillSavingsInr > 0 ? standalone.grossBillSavingsInr : null,
      additionalWasteDiversionKg: isWaste ? standalone.wasteDivertedKg : null,
      relevantBuildingId: item.eligibleBuildingIds.length === 1 ? item.eligibleBuildingIds[0] : null,
      relevantTransportModeId: item.commuteShiftTarget,
      relevantWasteCategory: item.eligibleWasteCategories.length === 1 ? item.eligibleWasteCategories[0] : null,
      relevantLocationId: null,
      suggestedDepartment: inferDepartment(item.category, item.id),
      estimatedDuration: item.implementationDuration,
      suggestedStage: inferStage(item.implementationDuration, false),
      dependencies: [...item.dependencies],
      applicableInterventionIds: [item.id],
      recommendationReason: item.explanation,
      calculationBoundary: isWaste
        ? 'Mass diversion only — EF010–EF014 remain NOT_ASSIGNED and composting/landfill baseline splits are absent.'
        : item.category === 'electricity'
          ? 'Grid electricity CO2 (treated as CO2e) via EF001.'
          : 'Motorised lifecycle proxy factors vs. zero operational active travel.',
      dataLimitations: [
        'Implementation cost and reduction percentage are illustrative planning assumptions, not actual ANITS quotations.',
        ...(item.annualOperatingCostInr === null ? ['Recurring annual operating cost is unknown.'] : []),
      ],
      assumptionStatus: 'ILLUSTRATIVE_ASSUMPTION',
      sourceDataset:
        item.category === 'electricity'
          ? 'campus_electricity_2027.csv'
          : item.category === 'transportation'
            ? 'campus_transportation_2027.csv'
            : 'campus_waste_recycling_2027.csv',
      datasetVersion,
      calculationVersion: CALC_VERSION,
    });
  }

  // --- 3. DATA QUALITY RECOMMENDATIONS ---
  if (qualityReport.unassignedEmissionFactors.length > 0) {
    const dqPriority = calculatePriorityScore({
      rankingGroup: 'data-improvement',
      carbonSavingsKgCo2e: null,
      wasteDivertedKg: null,
      costInr: null,
      durationLabel: '0–30 days',
      targetReductionPct: input.targetReductionPct,
      baselineFootprintKgCo2e: snapshot.totalQuantifiedEmissionsKgCo2eEstimate,
    });
    pushUnique({
      id: 'rec-dq-waste-factors',
      title: 'Collect verified waste treatment splits & material factors',
      category: 'data-quality',
      subcategory: 'Emission Factor Coverage',
      rankingGroup: 'data-improvement',
      domain: 'recycling',
      priority: dqPriority.band,
      priorityScore: null,
      priorityBreakdown: dqPriority,
      summary: 'Five waste materials lack verified CO2e factors and organic composting vs. landfill splits are missing.',
      problemIdentified: `${qualityReport.unassignedEmissionFactors.length} unassigned factors (EF010–EF014).`,
      supportingEvidence: qualityReport.unassignedEmissionFactors.join(', '),
      relevantMeasurements: [`${qualityReport.unassignedEmissionFactors.length} NOT_ASSIGNED factors`],
      relevantEmissionFactors: ['EF008', 'EF009', 'EF010–EF014'],
      recommendedAction: 'Log actual organic waste sent to composting vs. landfill and adopt verified regional material factors before quantifying waste CO2e.',
      estimatedCostInr: null,
      estimatedAnnualCarbonSavingsKgCo2e: null,
      estimatedElectricitySavingsKwh: null,
      estimatedFinancialSavingsInr: null,
      additionalWasteDiversionKg: null,
      relevantBuildingId: null,
      relevantTransportModeId: null,
      relevantWasteCategory: null,
      relevantLocationId: null,
      suggestedDepartment: 'Sustainability Committee',
      estimatedDuration: '0–30 days',
      suggestedStage: 'immediate',
      dependencies: [],
      applicableInterventionIds: [],
      recommendationReason: 'Improves accounting completeness without fabricating unsupported carbon figures.',
      calculationBoundary: 'Data governance — separate from physical environmental performance.',
      dataLimitations: ['Does not represent poor recycling performance.'],
      assumptionStatus: 'DATA_REQUIRED',
      sourceDataset: 'campus_emission_factors_assumptions.csv',
      datasetVersion,
      calculationVersion: CALC_VERSION,
    });
  }

  pushUnique({
    id: 'rec-dq-verify-tariff',
    title: 'Verify campus electricity tariff against actual bills',
    category: 'data-quality',
    subcategory: 'Financial Assumptions',
    rankingGroup: 'data-improvement',
    domain: 'electricity',
    priority: 'Data Required',
    priorityScore: null,
    priorityBreakdown: calculatePriorityScore({
      rankingGroup: 'data-improvement',
      carbonSavingsKgCo2e: null,
      wasteDivertedKg: null,
      costInr: null,
      durationLabel: '0–30 days',
      targetReductionPct: input.targetReductionPct,
      baselineFootprintKgCo2e: snapshot.totalQuantifiedEmissionsKgCo2eEstimate,
    }),
    summary: `Bill savings currently use an illustrative ₹${input.tariffInrPerKwh}/kWh assumption.`,
    problemIdentified: 'No institutional electricity tariff exists in the 2027 dataset.',
    supportingEvidence: `Active configured tariff: ₹${input.tariffInrPerKwh}/kWh (flat rate, excluding demand charges/taxes).`,
    relevantMeasurements: [`₹${input.tariffInrPerKwh}/kWh assumed`],
    relevantEmissionFactors: [],
    recommendedAction: 'Replace illustrative tariff with actual average rate from 12 months of campus utility bills inside Assumption Settings.',
    estimatedCostInr: null,
    estimatedAnnualCarbonSavingsKgCo2e: null,
    estimatedElectricitySavingsKwh: null,
    estimatedFinancialSavingsInr: null,
    additionalWasteDiversionKg: null,
    relevantBuildingId: null,
    relevantTransportModeId: null,
    relevantWasteCategory: null,
    relevantLocationId: null,
    suggestedDepartment: 'Administration and Finance',
    estimatedDuration: '0–30 days',
    suggestedStage: 'immediate',
    dependencies: [],
    applicableInterventionIds: [],
    recommendationReason: 'Improves accuracy of electricity bill savings and payback estimates.',
    calculationBoundary: 'Financial data quality.',
    dataLimitations: ['Does not affect physical kWh or CO2 calculations.'],
    assumptionStatus: 'DATA_REQUIRED',
    sourceDataset: 'campus_electricity_2027.csv',
    datasetVersion,
    calculationVersion: CALC_VERSION,
  });

  // Deterministic sort: highest score first within scored items, then Data Required, then stable ID
  recs.sort((a, b) => {
    const aScore = a.priorityScore ?? -1;
    const bScore = b.priorityScore ?? -1;
    if (bScore !== aScore) return bScore - aScore;
    return a.id.localeCompare(b.id);
  });

  return recs;
}

export interface ProgressSummary {
  totalTracked: number;
  planned: number;
  inProgress: number;
  completed: number;
  deferred: number;
  completionPct: number;
  deferredPolicyNote: string;
}

export function computeProgressSummary(actions: TrackedAction[]): ProgressSummary {
  const planned = actions.filter((a) => a.status === 'Planned').length;
  const inProgress = actions.filter((a) => a.status === 'In Progress').length;
  const completed = actions.filter((a) => a.status === 'Completed').length;
  const deferred = actions.filter((a) => a.status === 'Deferred').length;
  const activeDenominator = actions.length - deferred;
  const completionPct = activeDenominator > 0 ? (completed / activeDenominator) * 100 : 0;

  return {
    totalTracked: actions.length,
    planned,
    inProgress,
    completed,
    deferred,
    completionPct,
    deferredPolicyNote:
      'Deferred actions are excluded from the completion percentage denominator (Completed ÷ Non-Deferred Tracked Actions).',
  };
}
