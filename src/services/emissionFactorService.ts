import type { EmissionFactorRecord } from '@/types';

/**
 * Explicit typed mapping between transportation mode IDs and emission factor IDs.
 * Zero eval() or dynamic formula execution is ever performed.
 */
export const TRANSPORT_MODE_FACTOR_MAP: Record<string, string> = {
  M01: 'EF002', // College Bus
  M02: 'EF003', // Public Bus
  M03: 'EF004', // Two-wheeler
  M04: 'EF005', // Car
  M05: 'EF006', // Bicycle
  M06: 'EF007', // Walking
};

export const ELECTRICITY_FACTOR_ID = 'EF001';
export const ORGANIC_COMPOSTING_FACTOR_ID = 'EF008';
export const ORGANIC_LANDFILLING_FACTOR_ID = 'EF009';

export interface EmissionFactorRegistry {
  all: EmissionFactorRecord[];
  byId: Map<string, EmissionFactorRecord>;
  getFactor: (factorId: string) => EmissionFactorRecord | null;
  getNumericFactor: (factorId: string) => number | null;
  applyTransportFactorKg: (modeId: string, passengerKm: number) => number | null;
  applyElectricityFactorKg: (kwh: number) => number | null;
  applyOrganicTreatmentKg: (
    compostedKg: number,
    landfilledKg: number,
  ) => number | null;
}

/**
 * Normalizes unit-bearing factor values into kg emissions without hardcoding factors.
 */
export function convertFactorValueToKgPerActivity(
  factor: EmissionFactorRecord,
): number | null {
  if (factor.status !== 'ASSIGNED' || factor.factorValue === null) {
    return null;
  }
  const unit = factor.factorUnit.toLowerCase();
  if (unit.startsWith('g ')) {
    return factor.factorValue / 1000;
  }
  if (unit.startsWith('kg ')) {
    return factor.factorValue;
  }
  return null;
}

export function createEmissionFactorRegistry(
  baseFactors: EmissionFactorRecord[],
  overrides: Record<string, number> = {},
): EmissionFactorRegistry {
  const byId = new Map<string, EmissionFactorRecord>();
  const all: EmissionFactorRecord[] = baseFactors.map((factor) => {
    const overrideValue = overrides[factor.factorId];
    if (overrideValue !== undefined && Number.isFinite(overrideValue) && overrideValue >= 0) {
      const overridden: EmissionFactorRecord = {
        ...factor,
        factorValue: overrideValue,
        classification: 'USER_OVERRIDE',
        status: 'ASSIGNED',
        isUserOverride: true,
      };
      byId.set(factor.factorId, overridden);
      return overridden;
    }
    byId.set(factor.factorId, factor);
    return factor;
  });

  const getFactor = (factorId: string): EmissionFactorRecord | null =>
    byId.get(factorId) ?? null;

  const getNumericFactor = (factorId: string): number | null => {
    const f = byId.get(factorId);
    if (!f || f.status !== 'ASSIGNED' || f.factorValue === null) return null;
    return f.factorValue;
  };

  const applyElectricityFactorKg = (kwh: number): number | null => {
    if (!Number.isFinite(kwh) || kwh < 0) return null;
    const f = byId.get(ELECTRICITY_FACTOR_ID);
    if (!f) return null;
    const perUnit = convertFactorValueToKgPerActivity(f);
    if (perUnit === null) return null;
    return kwh * perUnit;
  };

  const applyTransportFactorKg = (modeId: string, passengerKm: number): number | null => {
    if (!Number.isFinite(passengerKm) || passengerKm < 0) return null;
    const factorId = TRANSPORT_MODE_FACTOR_MAP[modeId];
    if (!factorId) return null;
    const f = byId.get(factorId);
    if (!f) return null;
    const perUnit = convertFactorValueToKgPerActivity(f);
    if (perUnit === null) return null;
    return passengerKm * perUnit;
  };

  const applyOrganicTreatmentKg = (
    compostedKg: number,
    landfilledKg: number,
  ): number | null => {
    if (
      !Number.isFinite(compostedKg) ||
      !Number.isFinite(landfilledKg) ||
      compostedKg < 0 ||
      landfilledKg < 0
    ) {
      return null;
    }
    const compostFactor = byId.get(ORGANIC_COMPOSTING_FACTOR_ID);
    const landfillFactor = byId.get(ORGANIC_LANDFILLING_FACTOR_ID);
    if (!compostFactor || !landfillFactor) return null;
    const cRate = convertFactorValueToKgPerActivity(compostFactor);
    const lRate = convertFactorValueToKgPerActivity(landfillFactor);
    if (cRate === null || lRate === null) return null;
    return compostedKg * cRate + landfilledKg * lRate;
  };

  return {
    all,
    byId,
    getFactor,
    getNumericFactor,
    applyTransportFactorKg,
    applyElectricityFactorKg,
    applyOrganicTreatmentKg,
  };
}
