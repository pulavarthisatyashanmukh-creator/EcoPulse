import type { EmissionFactorRegistry } from '@/services/emissionFactorService';
import type { ElectricityRecord } from '@/types';

export interface DailyElectricityPoint {
  date: string;
  consumptionKwh: number;
  occupancyPersonDays: number;
  emissionsKgCo2: number | null;
}

export interface MonthlyElectricityPoint {
  monthNumber: number;
  monthName: string;
  consumptionKwh: number;
  occupancyPersonDays: number;
  emissionsKgCo2: number | null;
}

export interface BuildingElectricitySummary {
  buildingId: string;
  buildingName: string;
  buildingType: string;
  consumptionKwh: number;
  occupancyPersonDays: number;
  kwhPerOccupiedPersonDay: number | null;
  shareOfTotalPct: number;
  emissionsKgCo2: number | null;
}

export interface BuildingTypeElectricitySummary {
  buildingType: string;
  consumptionKwh: number;
  shareOfTotalPct: number;
  emissionsKgCo2: number | null;
}

export interface ElectricitySummary {
  recordCount: number;
  distinctDatesCount: number;
  totalConsumptionKwh: number;
  totalOccupiedPersonDays: number;
  kwhPerOccupiedPersonDay: number | null;
  averageDailyConsumptionKwh: number | null;
  weekdayConsumptionKwh: number;
  weekendConsumptionKwh: number;
  totalEmissionsKgCo2: number | null;
  emissionsUnit: 'kg CO2';
  emissionFactorId: 'EF001';
  peakDate: { date: string; consumptionKwh: number } | null;
  highestBuilding: BuildingElectricitySummary | null;
  lowestBuilding: BuildingElectricitySummary | null;
  highestIntensityBuilding: BuildingElectricitySummary | null;
  highestMonth: MonthlyElectricityPoint | null;
  daily: DailyElectricityPoint[];
  monthly: MonthlyElectricityPoint[];
  byBuilding: BuildingElectricitySummary[];
  byBuildingType: BuildingTypeElectricitySummary[];
}

export function calculateElectricitySummary(
  records: ElectricityRecord[],
  registry: EmissionFactorRegistry,
): ElectricitySummary {
  let totalConsumptionKwh = 0;
  let totalOccupiedPersonDays = 0;
  let weekdayConsumptionKwh = 0;
  let weekendConsumptionKwh = 0;

  const dailyMap = new Map<string, { kwh: number; occ: number }>();
  const monthlyMap = new Map<number, { name: string; kwh: number; occ: number }>();
  const buildingMap = new Map<
    string,
    { id: string; name: string; type: string; kwh: number; occ: number }
  >();
  const typeMap = new Map<string, number>();

  for (const r of records) {
    totalConsumptionKwh += r.electricityConsumptionKwh;
    if (r.estimatedDailyOccupancy > 0) {
      totalOccupiedPersonDays += r.estimatedDailyOccupancy;
    }

    if (r.isWeekend) weekendConsumptionKwh += r.electricityConsumptionKwh;
    else weekdayConsumptionKwh += r.electricityConsumptionKwh;

    const dEntry = dailyMap.get(r.date) ?? { kwh: 0, occ: 0 };
    dEntry.kwh += r.electricityConsumptionKwh;
    if (r.estimatedDailyOccupancy > 0) dEntry.occ += r.estimatedDailyOccupancy;
    dailyMap.set(r.date, dEntry);

    const mEntry = monthlyMap.get(r.monthNumber) ?? { name: r.monthName, kwh: 0, occ: 0 };
    mEntry.kwh += r.electricityConsumptionKwh;
    if (r.estimatedDailyOccupancy > 0) mEntry.occ += r.estimatedDailyOccupancy;
    monthlyMap.set(r.monthNumber, mEntry);

    const bEntry = buildingMap.get(r.buildingId) ?? {
      id: r.buildingId,
      name: r.buildingName,
      type: r.buildingType,
      kwh: 0,
      occ: 0,
    };
    bEntry.kwh += r.electricityConsumptionKwh;
    if (r.estimatedDailyOccupancy > 0) bEntry.occ += r.estimatedDailyOccupancy;
    buildingMap.set(r.buildingId, bEntry);

    typeMap.set(
      r.buildingType,
      (typeMap.get(r.buildingType) ?? 0) + r.electricityConsumptionKwh,
    );
  }

  const daily: DailyElectricityPoint[] = [...dailyMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, val]) => ({
      date,
      consumptionKwh: val.kwh,
      occupancyPersonDays: val.occ,
      emissionsKgCo2: registry.applyElectricityFactorKg(val.kwh),
    }));

  const monthly: MonthlyElectricityPoint[] = [...monthlyMap.entries()]
    .sort(([a], [b]) => a - b)
    .map(([monthNumber, val]) => ({
      monthNumber,
      monthName: val.name,
      consumptionKwh: val.kwh,
      occupancyPersonDays: val.occ,
      emissionsKgCo2: registry.applyElectricityFactorKg(val.kwh),
    }));

  const byBuilding: BuildingElectricitySummary[] = [...buildingMap.values()]
    .map((b) => ({
      buildingId: b.id,
      buildingName: b.name,
      buildingType: b.type,
      consumptionKwh: b.kwh,
      occupancyPersonDays: b.occ,
      kwhPerOccupiedPersonDay: b.occ > 0 ? b.kwh / b.occ : null,
      shareOfTotalPct:
        totalConsumptionKwh > 0 ? (b.kwh / totalConsumptionKwh) * 100 : 0,
      emissionsKgCo2: registry.applyElectricityFactorKg(b.kwh),
    }))
    .sort((a, b) => b.consumptionKwh - a.consumptionKwh);

  const byBuildingType: BuildingTypeElectricitySummary[] = [...typeMap.entries()]
    .map(([buildingType, consumptionKwh]) => ({
      buildingType,
      consumptionKwh,
      shareOfTotalPct:
        totalConsumptionKwh > 0 ? (consumptionKwh / totalConsumptionKwh) * 100 : 0,
      emissionsKgCo2: registry.applyElectricityFactorKg(consumptionKwh),
    }))
    .sort((a, b) => b.consumptionKwh - a.consumptionKwh);

  let peakDate: ElectricitySummary['peakDate'] = null;
  for (const d of daily) {
    if (!peakDate || d.consumptionKwh > peakDate.consumptionKwh) {
      peakDate = { date: d.date, consumptionKwh: d.consumptionKwh };
    }
  }

  let highestMonth: MonthlyElectricityPoint | null = null;
  for (const m of monthly) {
    if (!highestMonth || m.consumptionKwh > highestMonth.consumptionKwh) {
      highestMonth = m;
    }
  }

  const intensityCandidates = byBuilding.filter(
    (b) => b.kwhPerOccupiedPersonDay !== null,
  );
  const highestIntensityBuilding =
    intensityCandidates.length > 0
      ? intensityCandidates.reduce((best, curr) =>
          (curr.kwhPerOccupiedPersonDay ?? 0) > (best.kwhPerOccupiedPersonDay ?? 0)
            ? curr
            : best,
        )
      : null;

  return {
    recordCount: records.length,
    distinctDatesCount: daily.length,
    totalConsumptionKwh,
    totalOccupiedPersonDays,
    kwhPerOccupiedPersonDay:
      totalOccupiedPersonDays > 0
        ? totalConsumptionKwh / totalOccupiedPersonDays
        : null,
    averageDailyConsumptionKwh:
      daily.length > 0 ? totalConsumptionKwh / daily.length : null,
    weekdayConsumptionKwh,
    weekendConsumptionKwh,
    totalEmissionsKgCo2: registry.applyElectricityFactorKg(totalConsumptionKwh),
    emissionsUnit: 'kg CO2',
    emissionFactorId: 'EF001',
    peakDate,
    highestBuilding: byBuilding[0] ?? null,
    lowestBuilding: byBuilding.length > 0 ? byBuilding[byBuilding.length - 1] : null,
    highestIntensityBuilding,
    highestMonth,
    daily,
    monthly,
    byBuilding,
    byBuildingType,
  };
}
