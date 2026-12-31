import type { ElectricityRecord, WasteRecord } from '@/types';

export interface WeekdayWeekendDailyAvg {
  weekdayDays: number;
  weekendDays: number;
  weekdayTotalKwh: number;
  weekendTotalKwh: number;
  weekdayAvgDailyKwh: number | null;
  weekendAvgDailyKwh: number | null;
}

export function calculateElectricityDayTypeAverages(
  records: ElectricityRecord[],
): WeekdayWeekendDailyAvg {
  const weekdayDates = new Set<string>();
  const weekendDates = new Set<string>();
  let weekdayTotalKwh = 0;
  let weekendTotalKwh = 0;

  for (const r of records) {
    if (r.isWeekend) {
      weekendDates.add(r.date);
      weekendTotalKwh += r.electricityConsumptionKwh;
    } else {
      weekdayDates.add(r.date);
      weekdayTotalKwh += r.electricityConsumptionKwh;
    }
  }

  return {
    weekdayDays: weekdayDates.size,
    weekendDays: weekendDates.size,
    weekdayTotalKwh,
    weekendTotalKwh,
    weekdayAvgDailyKwh:
      weekdayDates.size > 0 ? weekdayTotalKwh / weekdayDates.size : null,
    weekendAvgDailyKwh:
      weekendDates.size > 0 ? weekendTotalKwh / weekendDates.size : null,
  };
}

export interface WasteHeatmapMatrix {
  categories: string[];
  locations: Array<{ id: string; name: string }>;
  cells: Record<
    string,
    {
      totalKg: number;
      recycledKg: number;
      recyclingRatePct: number | null;
    }
  >;
}

/**
 * Computes weighted recycling rate (%) matrix for location × waste category.
 * Key format: `${locationId}|${wasteCategory}`.
 */
export function buildWasteCategoryHeatmap(
  records: WasteRecord[],
): WasteHeatmapMatrix {
  const categorySet = new Set<string>();
  const locationMap = new Map<string, string>();
  const agg = new Map<string, { total: number; recycled: number }>();

  for (const r of records) {
    categorySet.add(r.wasteCategory);
    if (!locationMap.has(r.locationId)) {
      locationMap.set(r.locationId, r.campusLocation);
    }
    const key = `${r.locationId}|${r.wasteCategory}`;
    const entry = agg.get(key) ?? { total: 0, recycled: 0 };
    entry.total += r.totalWasteKg;
    entry.recycled += r.recycledWasteKg;
    agg.set(key, entry);
  }

  const categories = [...categorySet].sort();
  const locations = [...locationMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, name]) => ({ id, name }));

  const cells: WasteHeatmapMatrix['cells'] = {};
  for (const loc of locations) {
    for (const cat of categories) {
      const key = `${loc.id}|${cat}`;
      const val = agg.get(key);
      if (!val || val.total <= 0) {
        cells[key] = { totalKg: 0, recycledKg: 0, recyclingRatePct: null };
      } else {
        cells[key] = {
          totalKg: val.total,
          recycledKg: val.recycled,
          recyclingRatePct: (val.recycled / val.total) * 100,
        };
      }
    }
  }

  return { categories, locations, cells };
}

export interface MonthOverMonthDelta {
  previousMonthNumber: number;
  previousMonthName: string;
  currentValue: number;
  previousValue: number;
  deltaAbsolute: number;
  deltaPct: number | null;
}

/**
 * Computes true previous-month comparison inside 2027 only.
 * Never fabricates previous-year (2026) comparisons.
 */
export function computeMonthOverMonthDelta(
  currentMonthNumber: number | null,
  monthlyValues: Array<{ monthNumber: number; monthName: string; value: number | null }>,
): MonthOverMonthDelta | null {
  if (currentMonthNumber === null || currentMonthNumber <= 1) return null;
  const curr = monthlyValues.find((m) => m.monthNumber === currentMonthNumber);
  const prev = monthlyValues.find((m) => m.monthNumber === currentMonthNumber - 1);
  if (!curr || !prev || curr.value === null || prev.value === null) return null;

  const deltaAbsolute = curr.value - prev.value;
  const deltaPct = prev.value !== 0 ? (deltaAbsolute / prev.value) * 100 : null;

  return {
    previousMonthNumber: prev.monthNumber,
    previousMonthName: prev.monthName,
    currentValue: curr.value,
    previousValue: prev.value,
    deltaAbsolute,
    deltaPct,
  };
}
