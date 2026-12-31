import { calculateElectricitySummary, type ElectricitySummary } from './electricityCalculations';
import {
  calculateTransportationSummary,
  type TransportationSummary,
} from './transportationCalculations';
import { calculateWasteSummary, type WasteSummary } from './wasteCalculations';
import type { EmissionFactorRegistry } from '@/services/emissionFactorService';
import type {
  DashboardFilterState,
  EcoScoreConfig,
  EcoScoreResult,
  ElectricityRecord,
  LoadedDatasetBundle,
  OrganicTreatmentAssumption,
  TransportationRecord,
  WasteRecord,
} from '@/types';

export const DEFAULT_ELECTRICITY_TARIFF_INR = 8;

export const DEFAULT_ECOSCORE_CONFIG: EcoScoreConfig = {
  weights: {
    electricity: 0.4,
    transportation: 0.35,
    recycling: 0.25,
  },
  benchmarks: {
    // Internal illustrative EcoPulse reference bounds (not historical targets)
    electricityIntensityTargetKwhPerPersonDay: 1.5,
    electricityIntensityCeilingKwhPerPersonDay: 4.0,
    greenCommuteShareTargetPct: 85,
    recyclingRateTargetPct: 75,
  },
};

export const DEFAULT_FILTERS: DashboardFilterState = {
  year: 2027,
  month: null,
  quarter: null,
  startDate: null,
  endDate: null,
  dayType: 'all',
  buildingId: null,
  buildingType: null,
  modeId: null,
  wasteCategory: null,
  locationId: null,
};

function matchesDateAndDayFilter(
  row: { date: string; monthNumber: number; isWeekend: boolean },
  filters: DashboardFilterState,
): boolean {
  if (filters.month !== null && row.monthNumber !== filters.month) return false;
  if (filters.quarter !== null) {
    const q = Math.ceil(row.monthNumber / 3);
    if (q !== filters.quarter) return false;
  }
  if (filters.startDate && row.date < filters.startDate) return false;
  if (filters.endDate && row.date > filters.endDate) return false;
  if (filters.dayType === 'weekday' && row.isWeekend) return false;
  if (filters.dayType === 'weekend' && !row.isWeekend) return false;
  return true;
}

export function filterElectricityRecords(
  records: ElectricityRecord[],
  filters: DashboardFilterState,
): ElectricityRecord[] {
  return records.filter((r) => {
    if (!matchesDateAndDayFilter(r, filters)) return false;
    if (filters.buildingId && r.buildingId !== filters.buildingId) return false;
    if (filters.buildingType && r.buildingType !== filters.buildingType) return false;
    return true;
  });
}

export function filterTransportationRecords(
  records: TransportationRecord[],
  filters: DashboardFilterState,
): TransportationRecord[] {
  return records.filter((r) => {
    if (!matchesDateAndDayFilter(r, filters)) return false;
    if (filters.modeId && r.modeId !== filters.modeId) return false;
    return true;
  });
}

export function filterWasteRecords(
  records: WasteRecord[],
  filters: DashboardFilterState,
): WasteRecord[] {
  return records.filter((r) => {
    if (!matchesDateAndDayFilter(r, filters)) return false;
    if (filters.locationId && r.locationId !== filters.locationId) return false;
    if (filters.wasteCategory && r.wasteCategory !== filters.wasteCategory) return false;
    return true;
  });
}

export function isPartialPeriodFilter(filters: DashboardFilterState): boolean {
  return Boolean(
    filters.month !== null ||
      filters.quarter !== null ||
      filters.startDate !== null ||
      filters.endDate !== null ||
      filters.dayType !== 'all',
  );
}

export function hasDomainEntityFilter(filters: DashboardFilterState): boolean {
  return Boolean(
    filters.buildingId ||
      filters.buildingType ||
      filters.modeId ||
      filters.locationId ||
      filters.wasteCategory,
  );
}

export function getPeriodLabel(filters: DashboardFilterState): string {
  if (filters.startDate || filters.endDate) {
    return `${filters.startDate ?? '2027-01-01'} to ${filters.endDate ?? '2027-12-31'}`;
  }
  if (filters.month !== null) {
    const names = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];
    const base = `${names[filters.month - 1]} ${filters.year}`;
    return filters.dayType === 'all' ? base : `${base} (${filters.dayType}s)`;
  }
  if (filters.quarter !== null) {
    const base = `Q${filters.quarter} ${filters.year}`;
    return filters.dayType === 'all' ? base : `${base} (${filters.dayType}s)`;
  }
  if (filters.dayType !== 'all') {
    return `${filters.year} (${filters.dayType}s only)`;
  }
  return `Full Year ${filters.year}`;
}

export function calculateEcoScore(
  electricity: ElectricitySummary,
  transportation: TransportationSummary,
  waste: WasteSummary,
  config: EcoScoreConfig = DEFAULT_ECOSCORE_CONFIG,
): EcoScoreResult {
  const clamp = (val: number) => Math.max(0, Math.min(100, val));

  const elecIntensity = electricity.kwhPerOccupiedPersonDay;
  const elecScore =
    elecIntensity === null
      ? null
      : clamp(
          ((config.benchmarks.electricityIntensityCeilingKwhPerPersonDay - elecIntensity) /
            (config.benchmarks.electricityIntensityCeilingKwhPerPersonDay -
              config.benchmarks.electricityIntensityTargetKwhPerPersonDay)) *
            100,
        );

  const transportScore =
    transportation.recordCount === 0
      ? null
      : clamp(
          (transportation.greenCommuteShareByPassengerKmPct /
            config.benchmarks.greenCommuteShareTargetPct) *
            100,
        );

  const recyclingScore =
    waste.recordCount === 0
      ? null
      : clamp(
          (waste.overallRecyclingRatePct / config.benchmarks.recyclingRateTargetPct) * 100,
        );

  const parts: Array<{ score: number | null; weight: number }> = [
    { score: elecScore, weight: config.weights.electricity },
    { score: transportScore, weight: config.weights.transportation },
    { score: recyclingScore, weight: config.weights.recycling },
  ];

  const availableParts = parts.filter((p) => p.score !== null) as Array<{
    score: number;
    weight: number;
  }>;

  if (availableParts.length === 0) {
    return {
      score: null,
      rating: 'Unavailable',
      status: 'pending',
      isInternalIndicator: true,
      note: 'No valid records available in the selected filter window to calculate the internal EcoPulse EcoScore.',
      dimensions: [
        {
          id: 'electricity',
          label: 'Energy Intensity',
          weightPct: Math.round(config.weights.electricity * 100),
          status: 'pending',
          score: null,
        },
        {
          id: 'transportation',
          label: 'Green Commuting',
          weightPct: Math.round(config.weights.transportation * 100),
          status: 'pending',
          score: null,
        },
        {
          id: 'recycling',
          label: 'Waste Diversion',
          weightPct: Math.round(config.weights.recycling * 100),
          status: 'pending',
          score: null,
        },
      ],
    };
  }

  const totalWeight = availableParts.reduce((acc, p) => acc + p.weight, 0);
  const weightedScore =
    availableParts.reduce((acc, p) => acc + p.score * p.weight, 0) / totalWeight;

  let rating = 'Developing';
  if (weightedScore >= 80) rating = 'Leading';
  else if (weightedScore >= 65) rating = 'Strong';
  else if (weightedScore >= 45) rating = 'Moderate';

  return {
    score: weightedScore,
    rating,
    status: 'calculated',
    isInternalIndicator: true,
    note: 'Internal EcoPulse indicator computed from configurable illustrative benchmarks — not an official external sustainability rating or historical target.',
    dimensions: [
      {
        id: 'electricity',
        label: 'Energy Intensity',
        weightPct: Math.round(config.weights.electricity * 100),
        status: elecScore === null ? 'pending' : 'calculated',
        score: elecScore,
        metricSummary:
          elecIntensity === null
            ? 'No occupancy data'
            : `${elecIntensity.toFixed(2)} kWh / person-day`,
      },
      {
        id: 'transportation',
        label: 'Green Commuting',
        weightPct: Math.round(config.weights.transportation * 100),
        status: transportScore === null ? 'pending' : 'calculated',
        score: transportScore,
        metricSummary: `${transportation.greenCommuteShareByPassengerKmPct.toFixed(1)}% of p-km`,
      },
      {
        id: 'recycling',
        label: 'Waste Diversion',
        weightPct: Math.round(config.weights.recycling * 100),
        status: recyclingScore === null ? 'pending' : 'calculated',
        score: recyclingScore,
        metricSummary: `${waste.overallRecyclingRatePct.toFixed(1)}% recycled`,
      },
    ],
  };
}

export interface QuantifiedFootprintSummary {
  periodLabel: string;
  isPartialPeriod: boolean;
  hasEntityFilter: boolean;
  enrolledPopulation: number | null;
  electricityEmissionsKgCo2: number | null;
  transportationEmissionsKgCo2e: number | null;
  organicWasteEmissionsKgCo2e: number | null;
  /** Combines electricity CO2 + transport CO2e + optional explicit organic waste CO2e. */
  totalQuantifiedEmissionsKgCo2eEstimate: number | null;
  perStudentEmissionsKgCo2eEstimate: number | null;
  wasteIncluded: boolean;
  coverageDisclosure: string;
  electricity: ElectricitySummary;
  transportation: TransportationSummary;
  waste: WasteSummary;
  ecoScore: EcoScoreResult;
}

export function computeCampusSnapshot(
  bundle: LoadedDatasetBundle,
  registry: EmissionFactorRegistry,
  filters: DashboardFilterState,
  organicAssumption?: OrganicTreatmentAssumption,
  ecoScoreConfig: EcoScoreConfig = DEFAULT_ECOSCORE_CONFIG,
): QuantifiedFootprintSummary {
  const elecRows = filterElectricityRecords(bundle.electricity, filters);
  const transRows = filterTransportationRecords(bundle.transportation, filters);
  const wasteRows = filterWasteRecords(bundle.waste, filters);

  const enrolledPopulation = bundle.qualityReport.validatedEnrolledPopulation;

  const electricity = calculateElectricitySummary(elecRows, registry);
  const transportation = calculateTransportationSummary(transRows, registry);
  const waste = calculateWasteSummary(
    wasteRows,
    enrolledPopulation,
    registry,
    organicAssumption,
  );

  const wasteIncluded = waste.quantifiedOrganicEmissionsKgCo2e !== null;

  let totalQuantifiedEmissionsKgCo2eEstimate: number | null = null;
  if (
    electricity.totalEmissionsKgCo2 !== null &&
    transportation.totalEmissionsKgCo2e !== null
  ) {
    totalQuantifiedEmissionsKgCo2eEstimate =
      electricity.totalEmissionsKgCo2 +
      transportation.totalEmissionsKgCo2e +
      (waste.quantifiedOrganicEmissionsKgCo2e ?? 0);
  }

  const perStudentEmissionsKgCo2eEstimate =
    totalQuantifiedEmissionsKgCo2eEstimate !== null &&
    enrolledPopulation !== null &&
    enrolledPopulation > 0
      ? totalQuantifiedEmissionsKgCo2eEstimate / enrolledPopulation
      : null;

  const coverageDisclosure = wasteIncluded
    ? 'Electricity (CO2 as CO2e), transportation (CO2e), and user-specified organic waste treatment included. Non-organic waste CO2e is not quantified.'
    : 'Electricity and transportation included. Waste emissions are not quantified.';

  const ecoScore = calculateEcoScore(
    electricity,
    transportation,
    waste,
    ecoScoreConfig,
  );

  return {
    periodLabel: getPeriodLabel(filters),
    isPartialPeriod: isPartialPeriodFilter(filters),
    hasEntityFilter: hasDomainEntityFilter(filters),
    enrolledPopulation,
    electricityEmissionsKgCo2: electricity.totalEmissionsKgCo2,
    transportationEmissionsKgCo2e: transportation.totalEmissionsKgCo2e,
    organicWasteEmissionsKgCo2e: waste.quantifiedOrganicEmissionsKgCo2e,
    totalQuantifiedEmissionsKgCo2eEstimate,
    perStudentEmissionsKgCo2eEstimate,
    wasteIncluded,
    coverageDisclosure,
    electricity,
    transportation,
    waste,
    ecoScore,
  };
}
