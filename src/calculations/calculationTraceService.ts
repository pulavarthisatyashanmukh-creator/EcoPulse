import type { QuantifiedFootprintSummary } from './aggregationService';
import type { ScenarioEvaluationResult } from './scenarioService';
import type { EmissionFactorRegistry } from '@/services/emissionFactorService';
import type { DashboardFilterState, EcoScoreConfig } from '@/types';
import { formatCurrencyINR, formatNumber, formatPercent } from '@/utils';

export interface CalculationStep {
  label: string;
  expression: string;
  result: string;
}

export interface CalculationTrace {
  kpiId: string;
  kpiName: string;
  plainEnglishExplanation: string;
  reportingPeriod: string;
  activeFiltersSummary: string;
  inputs: Array<{ label: string; value: string }>;
  formula: string;
  substitution: string;
  steps: CalculationStep[];
  finalResult: string;
  emissionFactorSources: string[];
  calculationBoundary: string;
  exclusionsAndLimitations: string[];
  userOverridesActive: string[];
  unavailableReason?: string;
}

function summarizeActiveFilters(filters: DashboardFilterState): string {
  const parts: string[] = [];
  if (filters.month !== null) parts.push(`Month: ${filters.month}`);
  if (filters.quarter !== null) parts.push(`Quarter: Q${filters.quarter}`);
  if (filters.startDate) parts.push(`From: ${filters.startDate}`);
  if (filters.endDate) parts.push(`To: ${filters.endDate}`);
  if (filters.dayType !== 'all') parts.push(`Day type: ${filters.dayType}s`);
  if (filters.buildingId) parts.push(`Building: ${filters.buildingId}`);
  if (filters.buildingType) parts.push(`Type: ${filters.buildingType}`);
  if (filters.modeId) parts.push(`Mode: ${filters.modeId}`);
  if (filters.locationId) parts.push(`Location: ${filters.locationId}`);
  if (filters.wasteCategory) parts.push(`Category: ${filters.wasteCategory}`);
  return parts.length > 0 ? parts.join(' · ') : 'None (full 2027 dataset)';
}

/**
 * Generates an exact explainable calculation trace directly from live engine outputs.
 * Zero duplicated math — reads strictly from snapshot, scenario, and registry.
 */
export function buildCalculationTrace(
  kpiId: string,
  snapshot: QuantifiedFootprintSummary,
  scenario: ScenarioEvaluationResult,
  registry: EmissionFactorRegistry,
  filters: DashboardFilterState,
  ecoScoreConfig: EcoScoreConfig,
  factorOverrides: Record<string, number>,
): CalculationTrace | null {
  const activeFiltersSummary = summarizeActiveFilters(filters);
  const overrideList = Object.entries(factorOverrides).map(
    ([id, val]) => `${id} overridden to ${val}`,
  );
  const ef001 = registry.getFactor('EF001');

  switch (kpiId) {
    case 'total-co2e': {
      const steps: CalculationStep[] = [
        {
          label: 'Grid Electricity (CO2 as CO2e)',
          expression: `${formatNumber(snapshot.electricity.totalConsumptionKwh, 2)} kWh × ${ef001?.factorValue ?? 'N/A'} kg CO2/kWh`,
          result:
            snapshot.electricityEmissionsKgCo2 !== null
              ? `${formatNumber(snapshot.electricityEmissionsKgCo2, 3)} kg CO2`
              : 'Unavailable',
        },
        ...snapshot.transportation.byMode.map((m) => ({
          label: `Transport — ${m.transportMode} (${m.factorId ?? 'N/A'})`,
          expression: `${formatNumber(m.totalPassengerKm, 2)} p-km × ${registry.getNumericFactor(m.factorId ?? '') ?? 'N/A'} ${registry.getFactor(m.factorId ?? '')?.factorUnit ?? ''}`,
          result:
            m.totalEmissionsKgCo2e !== null
              ? `${formatNumber(m.totalEmissionsKgCo2e, 5)} kg CO2e`
              : 'Unavailable',
        })),
        {
          label: 'Transportation Total',
          expression: 'Sum across modes M01–M06',
          result:
            snapshot.transportationEmissionsKgCo2e !== null
              ? `${formatNumber(snapshot.transportationEmissionsKgCo2e, 5)} kg CO2e`
              : 'Unavailable',
        },
        {
          label: 'Waste Emissions',
          expression: snapshot.wasteIncluded
            ? 'Explicit user organic treatment assumption (EF008/EF009)'
            : 'No verified factors for EF010–EF014; no baseline treatment split',
          result: snapshot.wasteIncluded
            ? `${formatNumber(snapshot.organicWasteEmissionsKgCo2e ?? 0, 3)} kg CO2e`
            : 'Not quantified (excluded)',
        },
      ];

      return {
        kpiId,
        kpiName: 'Estimated Quantified Carbon Footprint',
        plainEnglishExplanation:
          'Total quantified greenhouse gas estimate combining campus electricity emissions and student commute emissions (plus organic waste only when explicit treatment assumptions are supplied).',
        reportingPeriod: snapshot.periodLabel,
        activeFiltersSummary,
        inputs: [
          {
            label: 'Electricity Consumption',
            value: `${formatNumber(snapshot.electricity.totalConsumptionKwh, 2)} kWh`,
          },
          {
            label: 'Commute Passenger-km',
            value: `${formatNumber(snapshot.transportation.totalPassengerKm, 2)} p-km`,
          },
          {
            label: 'Electricity Factor (EF001)',
            value: ef001?.factorValue !== null ? `${ef001?.factorValue} ${ef001?.factorUnit}` : 'Missing',
          },
        ],
        formula:
          'Total = (Electricity kWh × EF001) + Σ(Mode p-km × Mode Factor normalized to kg) + (Optional Organic Treatment CO2e)',
        substitution: `${formatNumber(snapshot.electricityEmissionsKgCo2 ?? 0, 3)} + ${formatNumber(snapshot.transportationEmissionsKgCo2e ?? 0, 5)}${snapshot.wasteIncluded ? ` + ${formatNumber(snapshot.organicWasteEmissionsKgCo2e ?? 0, 3)}` : ''}`,
        steps,
        finalResult:
          snapshot.totalQuantifiedEmissionsKgCo2eEstimate !== null
            ? `${formatNumber(snapshot.totalQuantifiedEmissionsKgCo2eEstimate, 5)} kg CO2e (${formatNumber(snapshot.totalQuantifiedEmissionsKgCo2eEstimate / 1000, 2)} tCO2e)`
            : 'Unavailable',
        emissionFactorSources: [
          `EF001: ${ef001?.sourceName ?? 'Unknown'} (${ef001?.sourceYear ?? 'N/A'})`,
          'EF002–EF005: OECD ITF / World Bank India transport proxies (2023)',
          'EF006–EF007: Zero operational tailpipe assumption',
        ],
        calculationBoundary:
          'Electricity CO2 treated as CO2e contribution; motorised transport uses lifecycle proxy factors; active travel is operational-only.',
        exclusionsAndLimitations: [
          'Paper, Plastic, Glass, Metal, and Other / Mixed waste CO2e are excluded (EF010–EF014 NOT_ASSIGNED).',
          'Baseline waste treatment pathways (composting vs. landfilling) are not supplied in the CSV.',
          'Synthetic demonstration dataset — not measured ANITS campus records.',
        ],
        userOverridesActive: overrideList,
      };
    }

    case 'recycling-rate':
      return {
        kpiId,
        kpiName: 'Weighted Recycling Rate',
        plainEnglishExplanation:
          'Percentage of total generated waste mass diverted into recycled streams during the selected reporting window.',
        reportingPeriod: snapshot.periodLabel,
        activeFiltersSummary,
        inputs: [
          {
            label: 'Total Recycled Waste',
            value: `${formatNumber(snapshot.waste.totalRecycledKg, 3)} kg`,
          },
          {
            label: 'Total Generated Waste',
            value: `${formatNumber(snapshot.waste.totalWasteKg, 3)} kg`,
          },
        ],
        formula: 'Recycling Rate (%) = (Σ recycled_waste_kg ÷ Σ total_waste_kg) × 100',
        substitution: `(${formatNumber(snapshot.waste.totalRecycledKg, 3)} ÷ ${formatNumber(snapshot.waste.totalWasteKg, 3)}) × 100`,
        steps: [
          {
            label: 'Unrecycled Waste Mass',
            expression: 'Σ unrecycled_waste_kg',
            result: `${formatNumber(snapshot.waste.totalUnrecycledKg, 3)} kg`,
          },
          {
            label: 'Weighted Ratio',
            expression: 'Sum of recycled divided by sum of total (never averages row %)',
            result: `${snapshot.waste.overallRecyclingRatePct.toFixed(8)}%`,
          },
        ],
        finalResult: formatPercent(snapshot.waste.overallRecyclingRatePct, 2),
        emissionFactorSources: ['Not applicable — mass-based indicator only.'],
        calculationBoundary: 'Covers all 6 waste categories across 8 campus locations.',
        exclusionsAndLimitations: [
          'Does not convert diverted mass into avoided CO2e because EF010–EF014 are NOT_ASSIGNED.',
          'Row-level percentages in CSV contain minor rounding diffs on small masses and are used only for validation.',
        ],
        userOverridesActive: [],
      };

    case 'projected-savings':
      return {
        kpiId,
        kpiName: 'Potential Carbon Savings',
        plainEnglishExplanation:
          'Estimated emissions avoided when active Scenario Simulator levers are applied relative to the immutable baseline.',
        reportingPeriod: snapshot.periodLabel,
        activeFiltersSummary,
        inputs: [
          {
            label: 'Electricity Reduction',
            value: `${scenario.inputs.electricityReductionPct}% (${scenario.inputs.electricityTargetBuildingIds.length === 0 ? 'All buildings' : scenario.inputs.electricityTargetBuildingIds.join(', ')})`,
          },
          {
            label: 'Green Commuting Shift',
            value: `${scenario.inputs.greenCommutingShiftPct}% (${scenario.inputs.commuteShiftSource} → ${scenario.inputs.commuteShiftTarget})`,
          },
        ],
        formula: 'Avoided Emissions = Electricity CO2 Avoided + Transport CO2e Avoided',
        substitution: `${formatNumber(scenario.electricityEmissionsAvoidedKgCo2 ?? 0, 4)} + ${formatNumber(scenario.transportEmissionsAvoidedKgCo2e ?? 0, 6)}`,
        steps: [
          {
            label: 'Electricity kWh Saved',
            expression: `${formatNumber(scenario.eligibleElectricityKwh, 2)} kWh × ${scenario.inputs.electricityReductionPct}%`,
            result: `${formatNumber(scenario.electricitySavedKwh, 2)} kWh`,
          },
          {
            label: 'Transport p-km Shifted',
            expression: `${formatNumber(scenario.eligiblePrivatePassengerKm, 2)} p-km × ${scenario.inputs.greenCommutingShiftPct}%`,
            result: `${formatNumber(scenario.shiftedPrivatePassengerKm, 2)} p-km`,
          },
          {
            label: 'Overall % Reduction',
            expression: 'Avoided ÷ Baseline × 100',
            result:
              scenario.overallReductionPct !== null
                ? formatPercent(scenario.overallReductionPct, 6)
                : 'Unavailable',
          },
        ],
        finalResult:
          scenario.totalEmissionsAvoidedKgCo2e !== null
            ? `${formatNumber(scenario.totalEmissionsAvoidedKgCo2e, 6)} kg CO2e`
            : 'Unavailable',
        emissionFactorSources: [
          `EF001: ${ef001?.factorValue ?? 'N/A'} kg CO2/kWh`,
          'EF002–EF007: Transport mode factors',
        ],
        calculationBoundary:
          'Separately modeled organic waste diversion (EF008/EF009) is NOT added into this total.',
        exclusionsAndLimitations: [
          scenario.wasteEmissionsNote,
          scenario.transportBoundaryDisclosure,
        ],
        userOverridesActive: overrideList,
      };

    case 'per-student-impact':
      return {
        kpiId,
        kpiName: 'Per-Student Environmental Impact',
        plainEnglishExplanation:
          'Quantified campus footprint normalized by the validated enrolled student population.',
        reportingPeriod: snapshot.periodLabel,
        activeFiltersSummary,
        inputs: [
          {
            label: 'Quantified Footprint',
            value:
              snapshot.totalQuantifiedEmissionsKgCo2eEstimate !== null
                ? `${formatNumber(snapshot.totalQuantifiedEmissionsKgCo2eEstimate, 5)} kg CO2e`
                : 'Unavailable',
          },
          {
            label: 'Validated Enrolled Students',
            value: snapshot.enrolledPopulation
              ? formatNumber(snapshot.enrolledPopulation, 0)
              : 'Unavailable',
          },
        ],
        formula: 'Per-Student Impact = Quantified Footprint ÷ Validated Enrolled Population',
        substitution: `${formatNumber(snapshot.totalQuantifiedEmissionsKgCo2eEstimate ?? 0, 5)} ÷ ${snapshot.enrolledPopulation ?? 'N/A'}`,
        steps: [
          {
            label: 'Population Derivation',
            expression: 'Sum(students_enrolled_in_mode) across M01–M06 for a single complete date',
            result: `${snapshot.enrolledPopulation ?? 'N/A'} (verified consistent across all 365 dates; never summed over 365 days)`,
          },
        ],
        finalResult:
          snapshot.perStudentEmissionsKgCo2eEstimate !== null
            ? `${formatNumber(snapshot.perStudentEmissionsKgCo2eEstimate, 6)} kg CO2e / student`
            : 'Unavailable',
        emissionFactorSources: ['Inherits factors from Estimated Quantified Carbon Footprint.'],
        calculationBoundary: snapshot.isPartialPeriod
          ? 'Reflects selected partial period only — not annualized.'
          : 'Full calendar year 2027.',
        exclusionsAndLimitations: [
          'Excludes faculty, staff, and visitors (dataset tracks enrolled student commute population only).',
          'Waste CO2e excluded unless organic treatment assumptions are explicitly enabled.',
        ],
        userOverridesActive: overrideList,
      };

    case 'cost-efficiency':
      return {
        kpiId,
        kpiName: 'Potential Electricity Bill Savings',
        plainEnglishExplanation:
          'Illustrative financial savings computed from simulated electricity kWh savings multiplied by the configured tariff assumption.',
        reportingPeriod: snapshot.periodLabel,
        activeFiltersSummary,
        inputs: [
          {
            label: 'Electricity Saved',
            value: `${formatNumber(scenario.electricitySavedKwh, 2)} kWh`,
          },
          {
            label: 'Configured Tariff (Illustrative)',
            value: `₹${formatNumber(scenario.electricityTariffInrPerKwh, 2)} / kWh`,
          },
        ],
        formula: 'Bill Savings (INR) = Electricity Saved (kWh) × Tariff (₹/kWh)',
        substitution: `${formatNumber(scenario.electricitySavedKwh, 2)} × ${scenario.electricityTariffInrPerKwh}`,
        steps: [
          {
            label: 'Eligible Building kWh',
            expression: `${formatNumber(scenario.eligibleElectricityKwh, 2)} kWh × ${scenario.inputs.electricityReductionPct}%`,
            result: `${formatNumber(scenario.electricitySavedKwh, 2)} kWh`,
          },
        ],
        finalResult: formatCurrencyINR(scenario.estimatedElectricityBillSavingsInr),
        emissionFactorSources: ['No emission factor applied — illustrative INR tariff assumption only.'],
        calculationBoundary: 'User-configurable flat tariff (excludes demand charges, slabs, and taxes).',
        exclusionsAndLimitations: [
          'No electricity tariff exists in the 2027 CSV dataset. Default ₹8/kWh is strictly a modelling assumption.',
        ],
        userOverridesActive: [],
      };

    case 'campus-ecoscore':
      return {
        kpiId,
        kpiName: 'Campus EcoScore',
        plainEnglishExplanation:
          'Internal composite 0–100 indicator summarizing energy intensity, green commuting share, and waste diversion performance.',
        reportingPeriod: snapshot.periodLabel,
        activeFiltersSummary,
        inputs: [
          {
            label: 'Energy Intensity Target / Ceiling',
            value: `${ecoScoreConfig.benchmarks.electricityIntensityTargetKwhPerPersonDay} – ${ecoScoreConfig.benchmarks.electricityIntensityCeilingKwhPerPersonDay} kWh/person-day`,
          },
          {
            label: 'Green Commute Target',
            value: `${ecoScoreConfig.benchmarks.greenCommuteShareTargetPct}% p-km`,
          },
          {
            label: 'Recycling Target',
            value: `${ecoScoreConfig.benchmarks.recyclingRateTargetPct}%`,
          },
        ],
        formula:
          'EcoScore = (Energy Score × wE) + (Mobility Score × wM) + (Recycling Score × wR)',
        substitution: snapshot.ecoScore.dimensions
          .map(
            (d) =>
              `${d.label}: ${d.score !== null ? d.score.toFixed(1) : 'N/A'} × ${d.weightPct}%`,
          )
          .join(' + '),
        steps: snapshot.ecoScore.dimensions.map((d) => ({
          label: `${d.label} (${d.weightPct}% weight)`,
          expression: d.metricSummary ?? 'N/A',
          result: d.score !== null ? `${d.score.toFixed(1)} / 100` : 'Unavailable',
        })),
        finalResult:
          snapshot.ecoScore.score !== null
            ? `${snapshot.ecoScore.score.toFixed(2)} / 100 (${snapshot.ecoScore.rating})`
            : 'Unavailable',
        emissionFactorSources: ['Internal EcoPulse benchmark indicator (no external certification).'],
        calculationBoundary: 'Configurable weights & benchmarks inside Assumptions & Reports.',
        exclusionsAndLimitations: [
          'Not an official sustainability certification or historical target comparison.',
        ],
        userOverridesActive: [],
      };

    default:
      return null;
  }
}
