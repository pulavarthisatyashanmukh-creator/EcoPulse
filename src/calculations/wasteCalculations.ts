import type { EmissionFactorRegistry } from '@/services/emissionFactorService';
import type { OrganicTreatmentAssumption, WasteRecord } from '@/types';

export interface DailyWastePoint {
  date: string;
  totalWasteKg: number;
  recycledWasteKg: number;
  unrecycledWasteKg: number;
  recyclingRatePct: number;
}

export interface MonthlyWastePoint {
  monthNumber: number;
  monthName: string;
  totalWasteKg: number;
  recycledWasteKg: number;
  unrecycledWasteKg: number;
  recyclingRatePct: number;
}

export interface LocationWasteSummary {
  locationId: string;
  campusLocation: string;
  totalWasteKg: number;
  recycledWasteKg: number;
  unrecycledWasteKg: number;
  recyclingRatePct: number;
  shareOfTotalPct: number;
}

export interface CategoryWasteSummary {
  wasteCategory: string;
  totalWasteKg: number;
  recycledWasteKg: number;
  unrecycledWasteKg: number;
  recyclingRatePct: number;
  shareOfTotalPct: number;
}

export interface OrganicTreatmentResult {
  enabled: boolean;
  availableOrganicWasteKg: number;
  compostedOrganicKg: number;
  landfilledOrganicKg: number;
  remainingUnquantifiedOrganicKg: number;
  totalNonOrganicUnquantifiedKg: number;
  emissionsKgCo2e: number | null;
  exceedsAvailableOrganic: boolean;
  warning: string | null;
}

export interface WasteSummary {
  recordCount: number;
  distinctDatesCount: number;
  totalWasteKg: number;
  totalRecycledKg: number;
  totalUnrecycledKg: number;
  /** Always calculated strictly as sum(recycled) / sum(total) * 100. */
  overallRecyclingRatePct: number;
  organicWasteKg: number;
  wasteDiversionPotentialKg: number;
  wasteGenerationPerStudentKg: number | null;
  highestWasteLocation: LocationWasteSummary | null;
  highestUnrecycledLocation: LocationWasteSummary | null;
  lowestRecyclingCategory: CategoryWasteSummary | null;
  daily: DailyWastePoint[];
  monthly: MonthlyWastePoint[];
  byLocation: LocationWasteSummary[];
  byCategory: CategoryWasteSummary[];
  /** Null by default — waste CO2e is NOT quantified unless explicit organic assumptions are provided. */
  quantifiedOrganicEmissionsKgCo2e: number | null;
  organicTreatment: OrganicTreatmentResult;
}

export function calculateWasteSummary(
  records: WasteRecord[],
  enrolledPopulation: number | null,
  registry: EmissionFactorRegistry,
  organicAssumption?: OrganicTreatmentAssumption,
): WasteSummary {
  let totalWasteKg = 0;
  let totalRecycledKg = 0;
  let totalUnrecycledKg = 0;
  let organicWasteKg = 0;

  const dailyMap = new Map<string, { total: number; rec: number; unrec: number }>();
  const monthlyMap = new Map<
    number,
    { name: string; total: number; rec: number; unrec: number }
  >();
  const locMap = new Map<
    string,
    { id: string; name: string; total: number; rec: number; unrec: number }
  >();
  const catMap = new Map<string, { total: number; rec: number; unrec: number }>();

  for (const r of records) {
    totalWasteKg += r.totalWasteKg;
    totalRecycledKg += r.recycledWasteKg;
    totalUnrecycledKg += r.unrecycledWasteKg;

    if (r.wasteCategory.trim().toLowerCase() === 'organic') {
      organicWasteKg += r.totalWasteKg;
    }

    const d = dailyMap.get(r.date) ?? { total: 0, rec: 0, unrec: 0 };
    d.total += r.totalWasteKg;
    d.rec += r.recycledWasteKg;
    d.unrec += r.unrecycledWasteKg;
    dailyMap.set(r.date, d);

    const m = monthlyMap.get(r.monthNumber) ?? {
      name: r.monthName,
      total: 0,
      rec: 0,
      unrec: 0,
    };
    m.total += r.totalWasteKg;
    m.rec += r.recycledWasteKg;
    m.unrec += r.unrecycledWasteKg;
    monthlyMap.set(r.monthNumber, m);

    const l = locMap.get(r.locationId) ?? {
      id: r.locationId,
      name: r.campusLocation,
      total: 0,
      rec: 0,
      unrec: 0,
    };
    l.total += r.totalWasteKg;
    l.rec += r.recycledWasteKg;
    l.unrec += r.unrecycledWasteKg;
    locMap.set(r.locationId, l);

    const c = catMap.get(r.wasteCategory) ?? { total: 0, rec: 0, unrec: 0 };
    c.total += r.totalWasteKg;
    c.rec += r.recycledWasteKg;
    c.unrec += r.unrecycledWasteKg;
    catMap.set(r.wasteCategory, c);
  }

  const overallRecyclingRatePct =
    totalWasteKg > 0 ? (totalRecycledKg / totalWasteKg) * 100 : 0;

  const daily: DailyWastePoint[] = [...dailyMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, val]) => ({
      date,
      totalWasteKg: val.total,
      recycledWasteKg: val.rec,
      unrecycledWasteKg: val.unrec,
      recyclingRatePct: val.total > 0 ? (val.rec / val.total) * 100 : 0,
    }));

  const monthly: MonthlyWastePoint[] = [...monthlyMap.entries()]
    .sort(([a], [b]) => a - b)
    .map(([monthNumber, val]) => ({
      monthNumber,
      monthName: val.name,
      totalWasteKg: val.total,
      recycledWasteKg: val.rec,
      unrecycledWasteKg: val.unrec,
      recyclingRatePct: val.total > 0 ? (val.rec / val.total) * 100 : 0,
    }));

  const byLocation: LocationWasteSummary[] = [...locMap.values()]
    .map((l) => ({
      locationId: l.id,
      campusLocation: l.name,
      totalWasteKg: l.total,
      recycledWasteKg: l.rec,
      unrecycledWasteKg: l.unrec,
      recyclingRatePct: l.total > 0 ? (l.rec / l.total) * 100 : 0,
      shareOfTotalPct: totalWasteKg > 0 ? (l.total / totalWasteKg) * 100 : 0,
    }))
    .sort((a, b) => b.totalWasteKg - a.totalWasteKg);

  const byCategory: CategoryWasteSummary[] = [...catMap.entries()]
    .map(([wasteCategory, c]) => ({
      wasteCategory,
      totalWasteKg: c.total,
      recycledWasteKg: c.rec,
      unrecycledWasteKg: c.unrec,
      recyclingRatePct: c.total > 0 ? (c.rec / c.total) * 100 : 0,
      shareOfTotalPct: totalWasteKg > 0 ? (c.total / totalWasteKg) * 100 : 0,
    }))
    .sort((a, b) => a.recyclingRatePct - b.recyclingRatePct);

  const highestUnrecycledLocation =
    byLocation.length > 0
      ? [...byLocation].sort((a, b) => b.unrecycledWasteKg - a.unrecycledWasteKg)[0]
      : null;

  // Optional organic waste treatment scenario (NEVER assumed automatically)
  const nonOrganicKg = Math.max(0, totalWasteKg - organicWasteKg);
  let organicTreatment: OrganicTreatmentResult = {
    enabled: false,
    availableOrganicWasteKg: organicWasteKg,
    compostedOrganicKg: 0,
    landfilledOrganicKg: 0,
    remainingUnquantifiedOrganicKg: organicWasteKg,
    totalNonOrganicUnquantifiedKg: nonOrganicKg,
    emissionsKgCo2e: null,
    exceedsAvailableOrganic: false,
    warning: null,
  };

  if (organicAssumption?.enabled) {
    const requestedCompost = Math.max(0, organicAssumption.compostedOrganicKg);
    const requestedLandfill = Math.max(0, organicAssumption.landfilledOrganicKg);
    const sumRequested = requestedCompost + requestedLandfill;
    const exceeds = sumRequested > organicWasteKg + 1e-6;

    if (exceeds) {
      organicTreatment = {
        enabled: true,
        availableOrganicWasteKg: organicWasteKg,
        compostedOrganicKg: requestedCompost,
        landfilledOrganicKg: requestedLandfill,
        remainingUnquantifiedOrganicKg: 0,
        totalNonOrganicUnquantifiedKg: nonOrganicKg,
        emissionsKgCo2e: null,
        exceedsAvailableOrganic: true,
        warning: `Assumed treatment quantities (${sumRequested.toFixed(1)} kg) exceed available organic waste (${organicWasteKg.toFixed(1)} kg).`,
      };
    } else {
      const emissions = registry.applyOrganicTreatmentKg(
        requestedCompost,
        requestedLandfill,
      );
      organicTreatment = {
        enabled: true,
        availableOrganicWasteKg: organicWasteKg,
        compostedOrganicKg: requestedCompost,
        landfilledOrganicKg: requestedLandfill,
        remainingUnquantifiedOrganicKg: Math.max(0, organicWasteKg - sumRequested),
        totalNonOrganicUnquantifiedKg: nonOrganicKg,
        emissionsKgCo2e: emissions,
        exceedsAvailableOrganic: false,
        warning:
          emissions === null
            ? 'EF008 or EF009 missing/invalid; cannot quantify organic treatment emissions.'
            : null,
      };
    }
  }

  return {
    recordCount: records.length,
    distinctDatesCount: daily.length,
    totalWasteKg,
    totalRecycledKg,
    totalUnrecycledKg,
    overallRecyclingRatePct,
    organicWasteKg,
    wasteDiversionPotentialKg: totalUnrecycledKg,
    wasteGenerationPerStudentKg:
      enrolledPopulation && enrolledPopulation > 0
        ? totalWasteKg / enrolledPopulation
        : null,
    highestWasteLocation: byLocation[0] ?? null,
    highestUnrecycledLocation,
    lowestRecyclingCategory: byCategory[0] ?? null,
    daily,
    monthly,
    byLocation,
    byCategory,
    quantifiedOrganicEmissionsKgCo2e: organicTreatment.emissionsKgCo2e,
    organicTreatment,
  };
}
