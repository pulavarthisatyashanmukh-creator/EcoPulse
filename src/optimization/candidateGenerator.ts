import {
  REFERENCE_MAX_ELECTRICITY_PCT,
  REFERENCE_MAX_TRANSPORT_PCT,
  STRATEGY_EFFORT_WEIGHTS,
  type EvaluatedCandidate,
  type PlanningConstraints,
} from './optimizationTypes';
import type { QuantifiedFootprintSummary } from '@/calculations';
import type { EmissionFactorRegistry } from '@/services/emissionFactorService';

export interface PrecomputedOptimizationContext {
  baselineElectricityKwh: number;
  eligibleElectricityKwh: number;
  eligibleBuildingIdsResolved: string[];
  baselineElectricityEmissionsKgCo2: number;
  baselineTransportEmissionsKgCo2e: number;
  baselineFootprintKgCo2e: number;
  eligibleSourcePassengerKm: number;
  eligibleSourceEmissionsKgCo2e: number;
  electricitySavingsPerPctKg: number;
  electricityKwhPerPct: number;
  transportSavingsPerPctKg: number;
  electricityTariffInrPerKwh: number;
  electricityValues: number[];
  transportValues: number[];
  valid: boolean;
  invalidReason?: string;
}

function resolveTargetWeights(constraints: PlanningConstraints): {
  M01: number;
  M02: number;
  M05: number;
  M06: number;
} {
  switch (constraints.commuteShiftTarget) {
    case 'M01':
      return { M01: 1, M02: 0, M05: 0, M06: 0 };
    case 'M02':
      return { M01: 0, M02: 1, M05: 0, M06: 0 };
    case 'M05':
      return { M01: 0, M02: 0, M05: 1, M06: 0 };
    case 'M06':
      return { M01: 0, M02: 0, M05: 0, M06: 1 };
    case 'custom': {
      const m = constraints.customTargetMix;
      const c1 = Math.max(0, Number.isFinite(m.collegeBusPct) ? m.collegeBusPct : 0);
      const c2 = Math.max(0, Number.isFinite(m.publicBusPct) ? m.publicBusPct : 0);
      const c3 = Math.max(0, Number.isFinite(m.bicyclePct) ? m.bicyclePct : 0);
      const c4 = Math.max(0, Number.isFinite(m.walkingPct) ? m.walkingPct : 0);
      const total = c1 + c2 + c3 + c4;
      if (total <= 0) return { M01: 0, M02: 0, M05: 1, M06: 0 };
      return { M01: c1 / total, M02: c2 / total, M05: c3 / total, M06: c4 / total };
    }
  }
}

export function resolveEligibleBuildings(
  snapshot: QuantifiedFootprintSummary,
  constraints: PlanningConstraints,
): { ids: string[]; eligibleKwh: number } {
  const excluded = new Set(constraints.excludedBuildingIds);
  const included =
    constraints.eligibleBuildingIds.length > 0
      ? new Set(constraints.eligibleBuildingIds)
      : null;

  const matched = snapshot.electricity.byBuilding.filter((b) => {
    if (excluded.has(b.buildingId)) return false;
    if (included && !included.has(b.buildingId)) return false;
    return true;
  });

  return {
    ids: matched.map((b) => b.buildingId),
    eligibleKwh: matched.reduce((acc, b) => acc + b.consumptionKwh, 0),
  };
}

export function buildOptimizationContext(
  snapshot: QuantifiedFootprintSummary,
  registry: EmissionFactorRegistry,
  constraints: PlanningConstraints,
  electricityTariffInrPerKwh: number,
): PrecomputedOptimizationContext {
  const baselineElecEm = snapshot.electricityEmissionsKgCo2;
  const baselineTransEm = snapshot.transportationEmissionsKgCo2e;

  if (baselineElecEm === null || baselineTransEm === null) {
    return {
      baselineElectricityKwh: snapshot.electricity.totalConsumptionKwh,
      eligibleElectricityKwh: 0,
      eligibleBuildingIdsResolved: [],
      baselineElectricityEmissionsKgCo2: 0,
      baselineTransportEmissionsKgCo2e: 0,
      baselineFootprintKgCo2e: 0,
      eligibleSourcePassengerKm: 0,
      eligibleSourceEmissionsKgCo2e: 0,
      electricitySavingsPerPctKg: 0,
      electricityKwhPerPct: 0,
      transportSavingsPerPctKg: 0,
      electricityTariffInrPerKwh,
      electricityValues: [],
      transportValues: [],
      valid: false,
      invalidReason: 'Missing required emission factor(s) for electricity or transportation.',
    };
  }

  const baselineFootprintKgCo2e = baselineElecEm + baselineTransEm;
  const { ids: eligibleBuildingIdsResolved, eligibleKwh } = resolveEligibleBuildings(
    snapshot,
    constraints,
  );

  // Precompute 1% electricity savings
  const electricityKwhPerPct = eligibleKwh * 0.01;
  const electricitySavingsPerPctKg =
    registry.applyElectricityFactorKg(electricityKwhPerPct) ?? 0;

  // Precompute 1% transportation shift savings (source -> target)
  const sourceModes = snapshot.transportation.byMode.filter((m) => {
    if (constraints.commuteShiftSource === 'both') {
      return m.modeId === 'M03' || m.modeId === 'M04';
    }
    return m.modeId === constraints.commuteShiftSource;
  });

  const eligibleSourcePassengerKm = sourceModes.reduce(
    (acc, m) => acc + m.totalPassengerKm,
    0,
  );
  const eligibleSourceEmissionsKgCo2e = sourceModes.reduce(
    (acc, m) => acc + (m.totalEmissionsKgCo2e ?? 0),
    0,
  );

  const weights = resolveTargetWeights(constraints);
  const pkmPerPct = eligibleSourcePassengerKm * 0.01;
  const repM01 = registry.applyTransportFactorKg('M01', pkmPerPct * weights.M01) ?? 0;
  const repM02 = registry.applyTransportFactorKg('M02', pkmPerPct * weights.M02) ?? 0;
  const repM05 = registry.applyTransportFactorKg('M05', pkmPerPct * weights.M05) ?? 0;
  const repM06 = registry.applyTransportFactorKg('M06', pkmPerPct * weights.M06) ?? 0;
  const displacedPerPct = eligibleSourceEmissionsKgCo2e * 0.01;
  const transportSavingsPerPctKg = displacedPerPct - (repM01 + repM02 + repM05 + repM06);

  // Build integer 1 pp candidate value lists respecting min/max/locks
  const maxElec = Math.max(0, Math.min(50, Math.floor(constraints.maxElectricityReductionPct)));
  const maxTrans = Math.max(0, Math.min(60, Math.floor(constraints.maxTransportShiftPct)));

  const electricityValues: number[] = [];
  if (constraints.electricityLocked) {
    const locked = Math.round(constraints.lockedElectricityReductionPct);
    if (locked >= 0 && locked <= maxElec) electricityValues.push(locked);
  } else {
    for (let e = 0; e <= maxElec; e++) electricityValues.push(e);
  }

  const transportValues: number[] = [];
  if (constraints.transportLocked) {
    const locked = Math.round(constraints.lockedTransportShiftPct);
    if (locked >= 0 && locked <= maxTrans) transportValues.push(locked);
  } else {
    for (let t = 0; t <= maxTrans; t++) transportValues.push(t);
  }

  const valid = electricityValues.length > 0 && transportValues.length > 0;

  return {
    baselineElectricityKwh: snapshot.electricity.totalConsumptionKwh,
    eligibleElectricityKwh: eligibleKwh,
    eligibleBuildingIdsResolved,
    baselineElectricityEmissionsKgCo2: baselineElecEm,
    baselineTransportEmissionsKgCo2e: baselineTransEm,
    baselineFootprintKgCo2e,
    eligibleSourcePassengerKm,
    eligibleSourceEmissionsKgCo2e,
    electricitySavingsPerPctKg,
    electricityKwhPerPct,
    transportSavingsPerPctKg,
    electricityTariffInrPerKwh: Math.max(0, Number.isFinite(electricityTariffInrPerKwh) ? electricityTariffInrPerKwh : 0),
    electricityValues,
    transportValues,
    valid,
    invalidReason: valid
      ? undefined
      : 'Locked values conflict with permitted maximum reduction bounds.',
  };
}

export function evaluateGridCandidates(
  ctx: PrecomputedOptimizationContext,
  requiredSavingsKgCo2e: number,
): EvaluatedCandidate[] {
  const tolerance = 1e-6;
  const candidates: EvaluatedCandidate[] = [];
  const neutralWeights = STRATEGY_EFFORT_WEIGHTS.balanced;

  for (const e of ctx.electricityValues) {
    const elecSavedKwh = ctx.electricityKwhPerPct * e;
    const elecAvoidedKg = ctx.electricitySavingsPerPctKg * e;
    const projElecEm = Math.max(0, ctx.baselineElectricityEmissionsKgCo2 - elecAvoidedKg);
    const normElec = e / REFERENCE_MAX_ELECTRICITY_PCT;
    const billSavings = elecSavedKwh * ctx.electricityTariffInrPerKwh;

    for (const t of ctx.transportValues) {
      const transAvoidedKg = ctx.transportSavingsPerPctKg * t;
      const projTransEm = Math.max(0, ctx.baselineTransportEmissionsKgCo2e - transAvoidedKg);
      const avoided = elecAvoidedKg + transAvoidedKg;
      const projected = Math.max(0, ctx.baselineFootprintKgCo2e - avoided);
      const achievedPct =
        ctx.baselineFootprintKgCo2e > 0
          ? (avoided / ctx.baselineFootprintKgCo2e) * 100
          : 0;

      const normTrans = t / REFERENCE_MAX_TRANSPORT_PCT;
      const neutralEffort =
        100 *
        (neutralWeights.electricity * normElec * normElec +
          neutralWeights.transportation * normTrans * normTrans);

      const gapOrOvershoot = avoided - requiredSavingsKgCo2e;
      const feasible = gapOrOvershoot >= -tolerance;

      candidates.push({
        electricityReductionPct: e,
        transportShiftPct: t,
        electricitySavedKwh: elecSavedKwh,
        electricityEmissionsAvoidedKgCo2: elecAvoidedKg,
        transportEmissionsAvoidedKgCo2e: transAvoidedKg,
        projectedElectricityEmissionsKgCo2: projElecEm,
        projectedTransportEmissionsKgCo2e: projTransEm,
        projectedFootprintKgCo2e: projected,
        avoidedEmissionsKgCo2e: avoided,
        achievedReductionPct: achievedPct,
        estimatedBillSavingsInr: billSavings,
        feasible,
        gapOrOvershootKgCo2e: gapOrOvershoot,
        normalizedElectricityEffort: normElec,
        normalizedTransportEffort: normTrans,
        neutralBalancedEffortScore: neutralEffort,
        maxNormalizedIntervention: Math.max(normElec, normTrans),
      });
    }
  }

  return candidates;
}
