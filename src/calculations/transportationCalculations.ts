import {
  TRANSPORT_MODE_FACTOR_MAP,
  type EmissionFactorRegistry,
} from '@/services/emissionFactorService';
import type { TransportationRecord } from '@/types';

/**
 * Explicit green commuting taxonomy derived strictly from dataset mode_category values.
 * - Green commuting = Shared motorized (College Bus, Public Bus) + Active zero-tailpipe (Bicycle, Walking)
 * - Active commuting = Active zero-tailpipe only (Bicycle, Walking)
 * - Individual motorized = Car, Two-wheeler
 */
export const GREEN_MODE_CATEGORIES = new Set([
  'Motorised - shared',
  'Active - zero tailpipe',
]);
export const ACTIVE_MODE_CATEGORY = 'Active - zero tailpipe';
export const INDIVIDUAL_MOTORIZED_CATEGORY = 'Motorised - individual';

export interface ModeTransportationSummary {
  modeId: string;
  transportMode: string;
  modeCategory: string;
  factorId: string | null;
  totalPassengerKm: number;
  totalEmissionsKgCo2e: number | null;
  shareOfEmissionsPct: number | null;
  shareOfPassengerKmPct: number;
  averageDailyCommuters: number;
  averageOneWayDistanceKm: number;
  totalStudentJourneys: number;
  isGreen: boolean;
  isActive: boolean;
}

export interface MonthlyTransportationPoint {
  monthNumber: number;
  monthName: string;
  totalPassengerKm: number;
  totalEmissionsKgCo2e: number | null;
}

export interface HolidayComparison {
  holidayDaysCount: number;
  regularDaysCount: number;
  holidayTotalPassengerKm: number;
  regularTotalPassengerKm: number;
  holidayAvgDailyPassengerKm: number | null;
  regularAvgDailyPassengerKm: number | null;
  holidayAvgDailyEmissionsKgCo2e: number | null;
  regularAvgDailyEmissionsKgCo2e: number | null;
}

export interface ModeShiftPotential {
  privateVehicleModes: string[];
  privatePassengerKm: number;
  privateEmissionsKgCo2e: number | null;
  potentialSavingIfShiftedToBus10PctKg: number | null;
  potentialSavingIfShiftedToActive10PctKg: number | null;
}

export interface TransportationSummary {
  recordCount: number;
  distinctDatesCount: number;
  totalPassengerKm: number;
  totalEmissionsKgCo2e: number | null;
  hasMissingFactor: boolean;
  totalCommuterDays: number;
  totalStudentJourneys: number;
  greenCommuteShareByCommutersPct: number;
  greenCommuteShareByJourneysPct: number;
  greenCommuteShareByPassengerKmPct: number;
  activeCommuteShareByCommutersPct: number;
  activeCommuteShareByPassengerKmPct: number;
  averageCommutingDistanceKm: number;
  highestEmittingMode: ModeTransportationSummary | null;
  byMode: ModeTransportationSummary[];
  monthly: MonthlyTransportationPoint[];
  holidayComparison: HolidayComparison;
  modeShiftPotential: ModeShiftPotential;
}

export function calculateTransportationSummary(
  records: TransportationRecord[],
  registry: EmissionFactorRegistry,
): TransportationSummary {
  let totalPassengerKm = 0;
  let totalEmissionsAccum = 0;
  let hasMissingFactor = false;

  let totalCommuterDays = 0;
  let greenCommuterDays = 0;
  let activeCommuterDays = 0;

  let totalStudentJourneys = 0;
  let greenStudentJourneys = 0;

  let greenPassengerKm = 0;
  let activePassengerKm = 0;

  let weightedDistSum = 0;
  let weightedDistWeight = 0;

  const modeMap = new Map<
    string,
    {
      modeId: string;
      name: string;
      category: string;
      pkm: number;
      emissions: number | null;
      commutersSum: number;
      journeysSum: number;
      daysCount: number;
      distSum: number;
    }
  >();

  const monthlyMap = new Map<
    number,
    { name: string; pkm: number; emissions: number | null }
  >();

  const holidayDates = new Set<string>();
  const regularDates = new Set<string>();
  let holidayPkm = 0;
  let regularPkm = 0;
  let holidayEmissions: number | null = 0;
  let regularEmissions: number | null = 0;

  for (const r of records) {
    const rowEmissions = registry.applyTransportFactorKg(r.modeId, r.dailyPassengerKm);
    if (rowEmissions === null) {
      hasMissingFactor = true;
    } else {
      totalEmissionsAccum += rowEmissions;
    }

    totalPassengerKm += r.dailyPassengerKm;
    totalCommuterDays += r.dailyStudentCommuters;
    const rowJourneys = r.dailyStudentCommuters * r.journeysPerStudentPerDay;
    totalStudentJourneys += rowJourneys;

    weightedDistSum += r.averageOneWayDistanceKm * r.dailyStudentCommuters;
    weightedDistWeight += r.dailyStudentCommuters;

    const isGreen = GREEN_MODE_CATEGORIES.has(r.modeCategory);
    const isActive = r.modeCategory === ACTIVE_MODE_CATEGORY;

    if (isGreen) {
      greenCommuterDays += r.dailyStudentCommuters;
      greenStudentJourneys += rowJourneys;
      greenPassengerKm += r.dailyPassengerKm;
    }
    if (isActive) {
      activeCommuterDays += r.dailyStudentCommuters;
      activePassengerKm += r.dailyPassengerKm;
    }

    const mEntry = modeMap.get(r.modeId) ?? {
      modeId: r.modeId,
      name: r.transportMode,
      category: r.modeCategory,
      pkm: 0,
      emissions: 0,
      commutersSum: 0,
      journeysSum: 0,
      daysCount: 0,
      distSum: 0,
    };
    mEntry.pkm += r.dailyPassengerKm;
    mEntry.emissions =
      mEntry.emissions === null || rowEmissions === null
        ? null
        : mEntry.emissions + rowEmissions;
    mEntry.commutersSum += r.dailyStudentCommuters;
    mEntry.journeysSum += rowJourneys;
    mEntry.daysCount += 1;
    mEntry.distSum += r.averageOneWayDistanceKm;
    modeMap.set(r.modeId, mEntry);

    const monthEntry = monthlyMap.get(r.monthNumber) ?? {
      name: r.monthName,
      pkm: 0,
      emissions: 0,
    };
    monthEntry.pkm += r.dailyPassengerKm;
    monthEntry.emissions =
      monthEntry.emissions === null || rowEmissions === null
        ? null
        : monthEntry.emissions + rowEmissions;
    monthlyMap.set(r.monthNumber, monthEntry);

    if (r.isIllustrativeHoliday) {
      holidayDates.add(r.date);
      holidayPkm += r.dailyPassengerKm;
      holidayEmissions =
        holidayEmissions === null || rowEmissions === null
          ? null
          : holidayEmissions + rowEmissions;
    } else {
      regularDates.add(r.date);
      regularPkm += r.dailyPassengerKm;
      regularEmissions =
        regularEmissions === null || rowEmissions === null
          ? null
          : regularEmissions + rowEmissions;
    }
  }

  const totalEmissionsKgCo2e =
    records.length === 0 ? 0 : hasMissingFactor ? null : totalEmissionsAccum;

  const byMode: ModeTransportationSummary[] = [...modeMap.values()]
    .map((m) => ({
      modeId: m.modeId,
      transportMode: m.name,
      modeCategory: m.category,
      factorId: TRANSPORT_MODE_FACTOR_MAP[m.modeId] ?? null,
      totalPassengerKm: m.pkm,
      totalEmissionsKgCo2e: m.emissions,
      shareOfEmissionsPct:
        totalEmissionsKgCo2e !== null &&
        totalEmissionsKgCo2e > 0 &&
        m.emissions !== null
          ? (m.emissions / totalEmissionsKgCo2e) * 100
          : null,
      shareOfPassengerKmPct:
        totalPassengerKm > 0 ? (m.pkm / totalPassengerKm) * 100 : 0,
      averageDailyCommuters: m.daysCount > 0 ? m.commutersSum / m.daysCount : 0,
      averageOneWayDistanceKm: m.daysCount > 0 ? m.distSum / m.daysCount : 0,
      totalStudentJourneys: m.journeysSum,
      isGreen: GREEN_MODE_CATEGORIES.has(m.category),
      isActive: m.category === ACTIVE_MODE_CATEGORY,
    }))
    .sort((a, b) => (b.totalEmissionsKgCo2e ?? -1) - (a.totalEmissionsKgCo2e ?? -1));

  const monthly: MonthlyTransportationPoint[] = [...monthlyMap.entries()]
    .sort(([a], [b]) => a - b)
    .map(([monthNumber, m]) => ({
      monthNumber,
      monthName: m.name,
      totalPassengerKm: m.pkm,
      totalEmissionsKgCo2e: m.emissions,
    }));

  const distinctDatesCount = new Set(records.map((r) => r.date)).size;

  // Potential private vehicle mode-shift analysis (10% illustrative benchmark)
  const privateModes = byMode.filter(
    (m) => m.modeCategory === INDIVIDUAL_MOTORIZED_CATEGORY,
  );
  const privatePassengerKm = privateModes.reduce((acc, m) => acc + m.totalPassengerKm, 0);
  const privateEmissionsKgCo2e = privateModes.some(
    (m) => m.totalEmissionsKgCo2e === null,
  )
    ? null
    : privateModes.reduce((acc, m) => acc + (m.totalEmissionsKgCo2e ?? 0), 0);

  const busReplacementEmissions = registry.applyTransportFactorKg(
    'M01',
    privatePassengerKm * 0.1,
  );
  const potentialSavingIfShiftedToBus10PctKg =
    privateEmissionsKgCo2e !== null && busReplacementEmissions !== null
      ? Math.max(0, privateEmissionsKgCo2e * 0.1 - busReplacementEmissions)
      : null;

  const potentialSavingIfShiftedToActive10PctKg =
    privateEmissionsKgCo2e !== null ? privateEmissionsKgCo2e * 0.1 : null;

  return {
    recordCount: records.length,
    distinctDatesCount,
    totalPassengerKm,
    totalEmissionsKgCo2e,
    hasMissingFactor,
    totalCommuterDays,
    totalStudentJourneys,
    greenCommuteShareByCommutersPct:
      totalCommuterDays > 0 ? (greenCommuterDays / totalCommuterDays) * 100 : 0,
    greenCommuteShareByJourneysPct:
      totalStudentJourneys > 0 ? (greenStudentJourneys / totalStudentJourneys) * 100 : 0,
    greenCommuteShareByPassengerKmPct:
      totalPassengerKm > 0 ? (greenPassengerKm / totalPassengerKm) * 100 : 0,
    activeCommuteShareByCommutersPct:
      totalCommuterDays > 0 ? (activeCommuterDays / totalCommuterDays) * 100 : 0,
    activeCommuteShareByPassengerKmPct:
      totalPassengerKm > 0 ? (activePassengerKm / totalPassengerKm) * 100 : 0,
    averageCommutingDistanceKm:
      weightedDistWeight > 0 ? weightedDistSum / weightedDistWeight : 0,
    highestEmittingMode: byMode[0] ?? null,
    byMode,
    monthly,
    holidayComparison: {
      holidayDaysCount: holidayDates.size,
      regularDaysCount: regularDates.size,
      holidayTotalPassengerKm: holidayPkm,
      regularTotalPassengerKm: regularPkm,
      holidayAvgDailyPassengerKm:
        holidayDates.size > 0 ? holidayPkm / holidayDates.size : null,
      regularAvgDailyPassengerKm:
        regularDates.size > 0 ? regularPkm / regularDates.size : null,
      holidayAvgDailyEmissionsKgCo2e:
        holidayDates.size > 0 && holidayEmissions !== null
          ? holidayEmissions / holidayDates.size
          : null,
      regularAvgDailyEmissionsKgCo2e:
        regularDates.size > 0 && regularEmissions !== null
          ? regularEmissions / regularDates.size
          : null,
    },
    modeShiftPotential: {
      privateVehicleModes: privateModes.map((m) => m.transportMode),
      privatePassengerKm,
      privateEmissionsKgCo2e,
      potentialSavingIfShiftedToBus10PctKg,
      potentialSavingIfShiftedToActive10PctKg,
    },
  };
}
