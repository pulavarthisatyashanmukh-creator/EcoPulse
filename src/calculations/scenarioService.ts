import {
  DEFAULT_ECOSCORE_CONFIG,
  calculateEcoScore,
  type QuantifiedFootprintSummary,
} from './aggregationService';
import type { EmissionFactorRegistry } from '@/services/emissionFactorService';
import type {
  CustomCommuteTargetMix,
  EcoScoreConfig,
  EcoScoreResult,
  ScenarioInputs,
  ScenarioPresetId,
} from '@/types';

export const DEFAULT_CUSTOM_TARGET_MIX: CustomCommuteTargetMix = {
  collegeBusPct: 35,
  publicBusPct: 25,
  bicyclePct: 25,
  walkingPct: 15,
};

export const DEFAULT_SCENARIO_INPUTS: ScenarioInputs = {
  electricityReductionPct: 0,
  electricityTargetBuildingIds: [],
  recyclingIncreasePct: 0,
  greenCommutingShiftPct: 0,
  commuteShiftSource: 'both',
  commuteShiftTarget: 'M05',
  customTargetMix: { ...DEFAULT_CUSTOM_TARGET_MIX },
  organicDiversion: {
    enabled: false,
    divertedFromLandfillToCompostKg: 0,
  },
};

export const SCENARIO_PRESETS: Record<
  Exclude<ScenarioPresetId, 'custom'>,
  { label: string; description: string; inputs: Partial<ScenarioInputs> }
> = {
  baseline: {
    label: 'Baseline',
    description: 'No intervention levers applied (2027 reference data).',
    inputs: {
      electricityReductionPct: 0,
      electricityTargetBuildingIds: [],
      recyclingIncreasePct: 0,
      greenCommutingShiftPct: 0,
      commuteShiftSource: 'both',
      commuteShiftTarget: 'M05',
    },
  },
  conservative: {
    label: 'Conservative',
    description: 'Low-disruption scheduling, awareness, and gradual bus shift.',
    inputs: {
      electricityReductionPct: 10,
      electricityTargetBuildingIds: [],
      recyclingIncreasePct: 10,
      greenCommutingShiftPct: 15,
      commuteShiftSource: 'both',
      commuteShiftTarget: 'M01',
    },
  },
  balanced: {
    label: 'Balanced',
    description: 'LED/HVAC retrofits, 20 pp recycling push, and mixed green commuting.',
    inputs: {
      electricityReductionPct: 20,
      electricityTargetBuildingIds: [],
      recyclingIncreasePct: 20,
      greenCommutingShiftPct: 30,
      commuteShiftSource: 'both',
      commuteShiftTarget: 'custom',
      customTargetMix: { ...DEFAULT_CUSTOM_TARGET_MIX },
    },
  },
  aggressive: {
    label: 'Aggressive',
    description: 'Deep efficiency, active mobility priority, and high diversion.',
    inputs: {
      electricityReductionPct: 40,
      electricityTargetBuildingIds: [],
      recyclingIncreasePct: 35,
      greenCommutingShiftPct: 50,
      commuteShiftSource: 'both',
      commuteShiftTarget: 'M05',
    },
  },
};

export interface ScenarioEvaluationResult {
  inputs: ScenarioInputs;
  electricityTariffInrPerKwh: number;

  // Electricity
  baselineElectricityKwh: number;
  eligibleElectricityKwh: number;
  projectedElectricityKwh: number;
  electricitySavedKwh: number;
  baselineElectricityEmissionsKgCo2: number | null;
  projectedElectricityEmissionsKgCo2: number | null;
  electricityEmissionsAvoidedKgCo2: number | null;
  estimatedElectricityBillSavingsInr: number;

  // Transportation
  baselineTransportEmissionsKgCo2e: number | null;
  projectedTransportEmissionsKgCo2e: number | null;
  transportEmissionsAvoidedKgCo2e: number | null;
  eligiblePrivatePassengerKm: number;
  shiftedPrivatePassengerKm: number;
  targetMixWeights: { M01: number; M02: number; M05: number; M06: number };
  transportBoundaryDisclosure: string;

  // Waste mass diversion
  baselineTotalWasteKg: number;
  baselineRecycledWasteKg: number;
  baselineUnrecycledWasteKg: number;
  baselineRecyclingRatePct: number;
  projectedRecyclingRatePct: number;
  projectedRecycledWasteKg: number;
  projectedUnrecycledWasteKg: number;
  additionalDivertedWasteKg: number;
  recyclingRateCappedAt100: boolean;
  wasteEmissionsNote: string;

  // Separately modeled optional organic landfill -> composting diversion
  organicDiversion: {
    enabled: boolean;
    availableOrganicKg: number;
    requestedDiversionKg: number;
    valid: boolean;
    landfillBaselineKgCo2e: number | null;
    compostProjectedKgCo2e: number | null;
    separatelyModeledSavingsKgCo2e: number | null;
    warning: string | null;
  };

  // Combined quantified footprint
  baselineCombinedEmissionsKgCo2e: number | null;
  projectedCombinedEmissionsKgCo2e: number | null;
  totalEmissionsAvoidedKgCo2e: number | null;
  overallReductionPct: number | null;

  // Per-student & EcoScore
  baselinePerStudentKgCo2e: number | null;
  projectedPerStudentKgCo2e: number | null;
  baselineEcoScore: EcoScoreResult;
  projectedEcoScore: EcoScoreResult;
}

function resolveTargetWeights(inputs: ScenarioInputs): {
  M01: number;
  M02: number;
  M05: number;
  M06: number;
} {
  switch (inputs.commuteShiftTarget) {
    case 'M01':
      return { M01: 1, M02: 0, M05: 0, M06: 0 };
    case 'M02':
      return { M01: 0, M02: 1, M05: 0, M06: 0 };
    case 'M05':
      return { M01: 0, M02: 0, M05: 1, M06: 0 };
    case 'M06':
      return { M01: 0, M02: 0, M05: 0, M06: 1 };
    case 'custom': {
      const m = inputs.customTargetMix;
      const c1 = Math.max(0, Number.isFinite(m.collegeBusPct) ? m.collegeBusPct : 0);
      const c2 = Math.max(0, Number.isFinite(m.publicBusPct) ? m.publicBusPct : 0);
      const c3 = Math.max(0, Number.isFinite(m.bicyclePct) ? m.bicyclePct : 0);
      const c4 = Math.max(0, Number.isFinite(m.walkingPct) ? m.walkingPct : 0);
      const total = c1 + c2 + c3 + c4;
      if (total <= 0) {
        return { M01: 0, M02: 0, M05: 1, M06: 0 };
      }
      return { M01: c1 / total, M02: c2 / total, M05: c3 / total, M06: c4 / total };
    }
  }
}

export function evaluateScenario(
  snapshot: QuantifiedFootprintSummary,
  registry: EmissionFactorRegistry,
  rawInputs: ScenarioInputs,
  electricityTariffInrPerKwh: number,
  ecoScoreConfig: EcoScoreConfig = DEFAULT_ECOSCORE_CONFIG,
): ScenarioEvaluationResult {
  const elecPct =
    Math.max(
      0,
      Math.min(50, Number.isFinite(rawInputs.electricityReductionPct) ? rawInputs.electricityReductionPct : 0),
    ) / 100;
  const commuteShiftPct =
    Math.max(
      0,
      Math.min(60, Number.isFinite(rawInputs.greenCommutingShiftPct) ? rawInputs.greenCommutingShiftPct : 0),
    ) / 100;
  const recyclingIncreasePp = Math.max(
    0,
    Math.min(100, Number.isFinite(rawInputs.recyclingIncreasePct) ? rawInputs.recyclingIncreasePct : 0),
  );

  const inputs: ScenarioInputs = {
    ...rawInputs,
    electricityReductionPct: elecPct * 100,
    greenCommutingShiftPct: commuteShiftPct * 100,
    recyclingIncreasePct: recyclingIncreasePp,
  };

  // --- 1. ELECTRICITY ---
  const baselineElectricityKwh = snapshot.electricity.totalConsumptionKwh;
  const targetSet =
    inputs.electricityTargetBuildingIds.length > 0
      ? new Set(inputs.electricityTargetBuildingIds)
      : null;

  const eligibleElectricityKwh = targetSet
    ? snapshot.electricity.byBuilding
        .filter((b) => targetSet.has(b.buildingId))
        .reduce((acc, b) => acc + b.consumptionKwh, 0)
    : baselineElectricityKwh;

  const electricitySavedKwh = eligibleElectricityKwh * elecPct;
  const projectedElectricityKwh = Math.max(0, baselineElectricityKwh - electricitySavedKwh);

  const baselineElectricityEmissionsKgCo2 = snapshot.electricity.totalEmissionsKgCo2;
  const electricityEmissionsAvoidedKgCo2 =
    baselineElectricityEmissionsKgCo2 !== null
      ? registry.applyElectricityFactorKg(electricitySavedKwh)
      : null;
  const projectedElectricityEmissionsKgCo2 =
    baselineElectricityEmissionsKgCo2 !== null && electricityEmissionsAvoidedKgCo2 !== null
      ? Math.max(0, baselineElectricityEmissionsKgCo2 - electricityEmissionsAvoidedKgCo2)
      : null;

  const tariff = Math.max(
    0,
    Number.isFinite(electricityTariffInrPerKwh) ? electricityTariffInrPerKwh : 0,
  );
  const estimatedElectricityBillSavingsInr = electricitySavedKwh * tariff;

  // --- 2. TRANSPORTATION ---
  const baselineTransportEmissionsKgCo2e = snapshot.transportation.totalEmissionsKgCo2e;
  const sourceModes = snapshot.transportation.byMode.filter((m) => {
    if (inputs.commuteShiftSource === 'both') return m.modeId === 'M03' || m.modeId === 'M04';
    return m.modeId === inputs.commuteShiftSource;
  });

  const eligiblePrivatePassengerKm = sourceModes.reduce(
    (acc, m) => acc + m.totalPassengerKm,
    0,
  );
  const sourceHasMissingFactor = sourceModes.some((m) => m.totalEmissionsKgCo2e === null);
  const eligibleSourceEmissionsKgCo2e = sourceHasMissingFactor
    ? null
    : sourceModes.reduce((acc, m) => acc + (m.totalEmissionsKgCo2e ?? 0), 0);

  const shiftedPrivatePassengerKm = eligiblePrivatePassengerKm * commuteShiftPct;
  const targetMixWeights = resolveTargetWeights(inputs);

  const repM01 = registry.applyTransportFactorKg('M01', shiftedPrivatePassengerKm * targetMixWeights.M01);
  const repM02 = registry.applyTransportFactorKg('M02', shiftedPrivatePassengerKm * targetMixWeights.M02);
  const repM05 = registry.applyTransportFactorKg('M05', shiftedPrivatePassengerKm * targetMixWeights.M05);
  const repM06 = registry.applyTransportFactorKg('M06', shiftedPrivatePassengerKm * targetMixWeights.M06);

  const replacementEmissionsKg =
    repM01 !== null && repM02 !== null && repM05 !== null && repM06 !== null
      ? repM01 + repM02 + repM05 + repM06
      : null;

  let transportEmissionsAvoidedKgCo2e: number | null = null;
  let projectedTransportEmissionsKgCo2e: number | null = baselineTransportEmissionsKgCo2e;

  if (
    baselineTransportEmissionsKgCo2e !== null &&
    eligibleSourceEmissionsKgCo2e !== null &&
    replacementEmissionsKg !== null
  ) {
    const displacedEmissionsKg = eligibleSourceEmissionsKgCo2e * commuteShiftPct;
    transportEmissionsAvoidedKgCo2e = displacedEmissionsKg - replacementEmissionsKg;
    projectedTransportEmissionsKgCo2e = Math.max(
      0,
      baselineTransportEmissionsKgCo2e - transportEmissionsAvoidedKgCo2e,
    );
  }

  const transportBoundaryDisclosure =
    'Motorised factors (EF002–EF005) reflect lifecycle passenger transport estimates, while Bicycle/Walking (EF006–EF007) represent zero operational tailpipe emissions only (excluding manufacturing/diet lifecycle). Interpret cross-mode comparisons with this boundary in mind.';

  // --- 3. RECYCLING RATE INCREASE ---
  const baselineTotalWasteKg = snapshot.waste.totalWasteKg;
  const baselineRecycledWasteKg = snapshot.waste.totalRecycledKg;
  const baselineUnrecycledWasteKg = snapshot.waste.totalUnrecycledKg;
  const baselineRecyclingRatePct = snapshot.waste.overallRecyclingRatePct;

  const rawProjectedRate = baselineRecyclingRatePct + recyclingIncreasePp;
  const recyclingRateCappedAt100 = rawProjectedRate > 100;
  const projectedRecyclingRatePct =
    baselineTotalWasteKg > 0 ? Math.min(100, rawProjectedRate) : 0;

  const projectedRecycledWasteKg =
    baselineTotalWasteKg > 0
      ? Math.min(
          baselineTotalWasteKg,
          (baselineTotalWasteKg * projectedRecyclingRatePct) / 100,
        )
      : 0;
  const additionalDivertedWasteKg = Math.max(
    0,
    projectedRecycledWasteKg - baselineRecycledWasteKg,
  );
  const projectedUnrecycledWasteKg = Math.max(
    0,
    baselineTotalWasteKg - projectedRecycledWasteKg,
  );

  // --- 4. OPTIONAL ORGANIC LANDFILL -> COMPOSTING DIVERSION (SEPARATE!) ---
  const availableOrganicKg = snapshot.waste.organicWasteKg;
  const requestedDiversionKg = Math.max(
    0,
    Number.isFinite(inputs.organicDiversion.divertedFromLandfillToCompostKg)
      ? inputs.organicDiversion.divertedFromLandfillToCompostKg
      : 0,
  );
  let organicDiversion: ScenarioEvaluationResult['organicDiversion'] = {
    enabled: false,
    availableOrganicKg,
    requestedDiversionKg: 0,
    valid: true,
    landfillBaselineKgCo2e: null,
    compostProjectedKgCo2e: null,
    separatelyModeledSavingsKgCo2e: null,
    warning: null,
  };

  if (inputs.organicDiversion.enabled) {
    if (requestedDiversionKg > availableOrganicKg + 1e-6) {
      organicDiversion = {
        enabled: true,
        availableOrganicKg,
        requestedDiversionKg,
        valid: false,
        landfillBaselineKgCo2e: null,
        compostProjectedKgCo2e: null,
        separatelyModeledSavingsKgCo2e: null,
        warning: `Diverted organic waste (${requestedDiversionKg.toFixed(1)} kg) exceeds available organic waste (${availableOrganicKg.toFixed(1)} kg).`,
      };
    } else {
      const landfillBase = registry.applyOrganicTreatmentKg(0, requestedDiversionKg);
      const compostProj = registry.applyOrganicTreatmentKg(requestedDiversionKg, 0);
      if (landfillBase === null || compostProj === null) {
        organicDiversion = {
          enabled: true,
          availableOrganicKg,
          requestedDiversionKg,
          valid: false,
          landfillBaselineKgCo2e: null,
          compostProjectedKgCo2e: null,
          separatelyModeledSavingsKgCo2e: null,
          warning:
            'EF008 or EF009 is missing or invalid; organic diversion savings cannot be quantified.',
        };
      } else {
        organicDiversion = {
          enabled: true,
          availableOrganicKg,
          requestedDiversionKg,
          valid: true,
          landfillBaselineKgCo2e: landfillBase,
          compostProjectedKgCo2e: compostProj,
          separatelyModeledSavingsKgCo2e: landfillBase - compostProj,
          warning: null,
        };
      }
    }
  }

  // --- 5. COMBINED QUANTIFIED FOOTPRINT ---
  const baselineCombinedEmissionsKgCo2e =
    baselineElectricityEmissionsKgCo2 !== null &&
    baselineTransportEmissionsKgCo2e !== null
      ? baselineElectricityEmissionsKgCo2 + baselineTransportEmissionsKgCo2e
      : null;

  const totalEmissionsAvoidedKgCo2e =
    electricityEmissionsAvoidedKgCo2 !== null &&
    transportEmissionsAvoidedKgCo2e !== null
      ? electricityEmissionsAvoidedKgCo2 + transportEmissionsAvoidedKgCo2e
      : null;

  const projectedCombinedEmissionsKgCo2e =
    baselineCombinedEmissionsKgCo2e !== null && totalEmissionsAvoidedKgCo2e !== null
      ? Math.max(0, baselineCombinedEmissionsKgCo2e - totalEmissionsAvoidedKgCo2e)
      : null;

  const overallReductionPct =
    baselineCombinedEmissionsKgCo2e !== null &&
    baselineCombinedEmissionsKgCo2e > 0 &&
    totalEmissionsAvoidedKgCo2e !== null
      ? (totalEmissionsAvoidedKgCo2e / baselineCombinedEmissionsKgCo2e) * 100
      : null;

  const pop = snapshot.enrolledPopulation;
  const baselinePerStudentKgCo2e =
    baselineCombinedEmissionsKgCo2e !== null && pop && pop > 0
      ? baselineCombinedEmissionsKgCo2e / pop
      : null;
  const projectedPerStudentKgCo2e =
    projectedCombinedEmissionsKgCo2e !== null && pop && pop > 0
      ? projectedCombinedEmissionsKgCo2e / pop
      : null;

  // --- 6. UPDATED ECOSCORE ---
  const totalPkm = snapshot.transportation.totalPassengerKm;
  const currentGreenPkm =
    (totalPkm * snapshot.transportation.greenCommuteShareByPassengerKmPct) / 100;
  const projectedGreenPkm = Math.min(totalPkm, currentGreenPkm + shiftedPrivatePassengerKm);
  const projectedGreenSharePct = totalPkm > 0 ? (projectedGreenPkm / totalPkm) * 100 : 0;

  const projectedEcoScore = calculateEcoScore(
    {
      ...snapshot.electricity,
      totalConsumptionKwh: projectedElectricityKwh,
      kwhPerOccupiedPersonDay:
        snapshot.electricity.totalOccupiedPersonDays > 0
          ? projectedElectricityKwh / snapshot.electricity.totalOccupiedPersonDays
          : null,
    },
    {
      ...snapshot.transportation,
      greenCommuteShareByPassengerKmPct: projectedGreenSharePct,
    },
    {
      ...snapshot.waste,
      totalRecycledKg: projectedRecycledWasteKg,
      totalUnrecycledKg: projectedUnrecycledWasteKg,
      overallRecyclingRatePct: projectedRecyclingRatePct,
    },
    ecoScoreConfig,
  );

  return {
    inputs,
    electricityTariffInrPerKwh: tariff,
    baselineElectricityKwh,
    eligibleElectricityKwh,
    projectedElectricityKwh,
    electricitySavedKwh,
    baselineElectricityEmissionsKgCo2,
    projectedElectricityEmissionsKgCo2,
    electricityEmissionsAvoidedKgCo2,
    estimatedElectricityBillSavingsInr,
    baselineTransportEmissionsKgCo2e,
    projectedTransportEmissionsKgCo2e,
    transportEmissionsAvoidedKgCo2e,
    eligiblePrivatePassengerKm,
    shiftedPrivatePassengerKm,
    targetMixWeights,
    transportBoundaryDisclosure,
    baselineTotalWasteKg,
    baselineRecycledWasteKg,
    baselineUnrecycledWasteKg,
    baselineRecyclingRatePct,
    projectedRecyclingRatePct,
    projectedRecycledWasteKg,
    projectedUnrecycledWasteKg,
    additionalDivertedWasteKg,
    recyclingRateCappedAt100,
    wasteEmissionsNote:
      'Additional recycled waste is tracked strictly in kg mass diverted. Because EF010–EF014 are NOT_ASSIGNED and actual baseline treatment pathways are unspecified, recycling increases are NOT automatically converted into CO2e savings.',
    organicDiversion,
    baselineCombinedEmissionsKgCo2e,
    projectedCombinedEmissionsKgCo2e,
    totalEmissionsAvoidedKgCo2e,
    overallReductionPct,
    baselinePerStudentKgCo2e,
    projectedPerStudentKgCo2e,
    baselineEcoScore: snapshot.ecoScore,
    projectedEcoScore,
  };
}
