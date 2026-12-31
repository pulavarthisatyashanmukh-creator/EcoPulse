import {
  computeCapitalPerAnnualTonneInr,
  computeCarbonSavingsPerInr,
  computeSimplePaybackYears,
} from './financialMetrics';
import { applyResidualWasteDiversion } from './overlapResolver';
import type {
  AttributedPortfolioItem,
  EvaluatedInterventionStandalone,
  PortfolioEvaluation,
} from './budgetTypes';
import type { QuantifiedFootprintSummary } from '@/calculations';
import type { InterventionDefinition } from '@/data/interventionAssumptions';
import type { EmissionFactorRegistry } from '@/services/emissionFactorService';

export interface PrecomputedBudgetAggregates {
  baselineFootprintKgCo2e: number;
  baselineElectricityKwh: number;
  baselineElectricityEmissionsKgCo2: number;
  baselineTransportEmissionsKgCo2e: number;
  baselineTotalWasteKg: number;
  baselineRecycledWasteKg: number;
  baselineUnrecycledWasteKg: number;
  buildingKwh: Map<string, number>;
  allBuildingIds: string[];
  modePkm: Map<string, number>;
  modeEmissionsKg: Map<string, number>;
  wasteUnrecycledByCategory: Map<string, number>;
  electricityTariffInrPerKwh: number;
}

export function buildBudgetAggregates(
  snapshot: QuantifiedFootprintSummary,
  tariffInrPerKwh: number,
): PrecomputedBudgetAggregates {
  const buildingKwh = new Map<string, number>();
  for (const b of snapshot.electricity.byBuilding) {
    buildingKwh.set(b.buildingId, b.consumptionKwh);
  }
  const modePkm = new Map<string, number>();
  const modeEmissionsKg = new Map<string, number>();
  for (const m of snapshot.transportation.byMode) {
    modePkm.set(m.modeId, m.totalPassengerKm);
    modeEmissionsKg.set(m.modeId, m.totalEmissionsKgCo2e ?? 0);
  }
  const wasteUnrecycledByCategory = new Map<string, number>();
  for (const c of snapshot.waste.byCategory) {
    wasteUnrecycledByCategory.set(c.wasteCategory, c.unrecycledWasteKg);
  }

  return {
    baselineFootprintKgCo2e:
      (snapshot.electricityEmissionsKgCo2 ?? 0) +
      (snapshot.transportationEmissionsKgCo2e ?? 0),
    baselineElectricityKwh: snapshot.electricity.totalConsumptionKwh,
    baselineElectricityEmissionsKgCo2: snapshot.electricityEmissionsKgCo2 ?? 0,
    baselineTransportEmissionsKgCo2e: snapshot.transportationEmissionsKgCo2e ?? 0,
    baselineTotalWasteKg: snapshot.waste.totalWasteKg,
    baselineRecycledWasteKg: snapshot.waste.totalRecycledKg,
    baselineUnrecycledWasteKg: snapshot.waste.totalUnrecycledKg,
    buildingKwh,
    allBuildingIds: [...buildingKwh.keys()].sort(),
    modePkm,
    modeEmissionsKg,
    wasteUnrecycledByCategory,
    electricityTariffInrPerKwh: Math.max(0, Number.isFinite(tariffInrPerKwh) ? tariffInrPerKwh : 0),
  };
}

/**
 * Evaluates a subset of interventions cleanly against precomputed aggregates
 * using deterministic ID sorting and activity-specific overlap prevention.
 */
export function evaluateInterventionPortfolio(
  selected: InterventionDefinition[],
  agg: PrecomputedBudgetAggregates,
  registry: EmissionFactorRegistry,
  availableBudgetInr: number,
  computeAttribution = false,
): PortfolioEvaluation {
  const sorted = [...selected].sort((a, b) => a.id.localeCompare(b.id));

  let totalCostInr = 0;
  let knownOpex = 0;
  let hasUnknownOperatingCosts = false;

  // Remaining mutable pools for THIS portfolio only (baseline stays immutable!)
  const remBuildingKwh = new Map<string, number>(agg.buildingKwh);
  const remModePkm = new Map<string, number>(agg.modePkm);
  const remWasteUnrecycled = new Map<string, number>(agg.wasteUnrecycledByCategory);

  let totalElecSavedKwh = 0;
  let totalElecAvoidedKg = 0;
  let totalTransAvoidedKg = 0;
  let totalWasteDivertedKg = 0;

  const attributedItems: AttributedPortfolioItem[] = [];

  for (const item of sorted) {
    totalCostInr += Math.round(item.implementationCostInr);
    if (item.annualOperatingCostInr === null) {
      hasUnknownOperatingCosts = true;
    } else {
      knownOpex += item.annualOperatingCostInr;
    }

    // 1. Electricity residual reduction
    let incElecSavedKwh = 0;
    if (item.electricityReductionPct > 0) {
      const targetBuildings =
        item.eligibleBuildingIds.length > 0
          ? item.eligibleBuildingIds
          : agg.allBuildingIds;
      const pct = Math.max(0, Math.min(100, item.electricityReductionPct)) / 100;
      for (const bid of targetBuildings) {
        const current = remBuildingKwh.get(bid) ?? 0;
        const delta = current * pct;
        remBuildingKwh.set(bid, Math.max(0, current - delta));
        incElecSavedKwh += delta;
      }
    }
    const incElecAvoidedKg = registry.applyElectricityFactorKg(incElecSavedKwh) ?? 0;

    // 2. Transportation shift (tracks remaining original source p-km — no double shifting!)
    let incTransAvoidedKg = 0;
    if (
      item.transportShiftPct > 0 &&
      item.commuteShiftSource &&
      item.commuteShiftTarget
    ) {
      const srcModes =
        item.commuteShiftSource === 'both'
          ? ['M03', 'M04']
          : [item.commuteShiftSource];
      const pct = Math.max(0, Math.min(100, item.transportShiftPct)) / 100;
      for (const mid of srcModes) {
        const remainingPkm = remModePkm.get(mid) ?? 0;
        const shiftedPkm = remainingPkm * pct;
        remModePkm.set(mid, Math.max(0, remainingPkm - shiftedPkm));
        const displacedEm = registry.applyTransportFactorKg(mid, shiftedPkm) ?? 0;
        const replacedEm =
          registry.applyTransportFactorKg(item.commuteShiftTarget, shiftedPkm) ?? 0;
        incTransAvoidedKg += Math.max(0, displacedEm - replacedEm);
      }
    }

    // 3. Waste mass diversion (tracks remaining unrecycled mass by category — NO CO2e fabricated!)
    let incWasteDivertedKg = 0;
    if (item.wasteDiversionPct > 0 && item.eligibleWasteCategories.length > 0) {
      for (const cat of item.eligibleWasteCategories) {
        const remaining = remWasteUnrecycled.get(cat) ?? 0;
        const res = applyResidualWasteDiversion(remaining, [item.wasteDiversionPct]);
        remWasteUnrecycled.set(cat, res.remainingUnrecycledKg);
        incWasteDivertedKg += res.divertedKg;
      }
    }

    const incBillSavings = incElecSavedKwh * agg.electricityTariffInrPerKwh;
    totalElecSavedKwh += incElecSavedKwh;
    totalElecAvoidedKg += incElecAvoidedKg;
    totalTransAvoidedKg += incTransAvoidedKg;
    totalWasteDivertedKg += incWasteDivertedKg;

    if (computeAttribution) {
      const standalone = evaluateStandaloneIntervention(item, agg, registry);
      attributedItems.push({
        ...standalone,
        incrementalCarbonSavingsKgCo2e: incElecAvoidedKg + incTransAvoidedKg,
        incrementalElectricitySavedKwh: incElecSavedKwh,
        incrementalBillSavingsInr: incBillSavings,
        incrementalWasteDivertedKg: incWasteDivertedKg,
        selectionReason: 'Selected in optimal constrained subset under active objective.',
      });
    }
  }

  const totalQuantifiedSavingsKgCo2e = totalElecAvoidedKg + totalTransAvoidedKg;
  const projectedFootprintKgCo2e = Math.max(
    0,
    agg.baselineFootprintKgCo2e - totalQuantifiedSavingsKgCo2e,
  );
  const reductionPct =
    agg.baselineFootprintKgCo2e > 0
      ? (totalQuantifiedSavingsKgCo2e / agg.baselineFootprintKgCo2e) * 100
      : 0;

  const grossElectricityBillSavingsInr =
    totalElecSavedKwh * agg.electricityTariffInrPerKwh;
  const netAnnualOperatingSavingsInr = hasUnknownOperatingCosts
    ? null
    : grossElectricityBillSavingsInr - knownOpex;

  const projectedRecycledKg = Math.min(
    agg.baselineTotalWasteKg,
    agg.baselineRecycledWasteKg + totalWasteDivertedKg,
  );
  const projectedRecyclingRatePct =
    agg.baselineTotalWasteKg > 0
      ? (projectedRecycledKg / agg.baselineTotalWasteKg) * 100
      : 0;

  return {
    selectedIds: sorted.map((s) => s.id),
    selectedMask: 0,
    totalCostInr,
    remainingBudgetInr: availableBudgetInr - totalCostInr,
    totalAnnualOperatingCostKnownInr: knownOpex,
    hasUnknownOperatingCosts,
    electricitySavedKwh: totalElecSavedKwh,
    electricityEmissionsAvoidedKgCo2: totalElecAvoidedKg,
    transportEmissionsAvoidedKgCo2e: totalTransAvoidedKg,
    totalQuantifiedSavingsKgCo2e,
    reductionPct,
    projectedFootprintKgCo2e,
    grossElectricityBillSavingsInr,
    netAnnualOperatingSavingsInr,
    simplePaybackYears: computeSimplePaybackYears(
      totalCostInr,
      netAnnualOperatingSavingsInr,
    ),
    grossPaybackYears: computeSimplePaybackYears(
      totalCostInr,
      grossElectricityBillSavingsInr,
    ),
    carbonSavingsPerInr: computeCarbonSavingsPerInr(
      totalQuantifiedSavingsKgCo2e,
      totalCostInr,
    ),
    capitalPerAnnualTonneInr: computeCapitalPerAnnualTonneInr(
      totalCostInr,
      totalQuantifiedSavingsKgCo2e,
    ),
    additionalWasteDivertedKg: totalWasteDivertedKg,
    projectedRecyclingRatePct,
    attributedItems,
  };
}

export function evaluateStandaloneIntervention(
  item: InterventionDefinition,
  agg: PrecomputedBudgetAggregates,
  registry: EmissionFactorRegistry,
): EvaluatedInterventionStandalone {
  const single = evaluateInterventionPortfolio([item], agg, registry, item.implementationCostInr, false);
  return {
    intervention: item,
    electricitySavedKwh: single.electricitySavedKwh,
    electricityEmissionsAvoidedKgCo2: single.electricityEmissionsAvoidedKgCo2,
    transportEmissionsAvoidedKgCo2e: single.transportEmissionsAvoidedKgCo2e,
    totalQuantifiedSavingsKgCo2e: single.totalQuantifiedSavingsKgCo2e,
    grossBillSavingsInr: single.grossElectricityBillSavingsInr,
    netAnnualSavingsInr: single.netAnnualOperatingSavingsInr,
    wasteDivertedKg: single.additionalWasteDivertedKg,
    capitalPerAnnualTonneInr: single.capitalPerAnnualTonneInr,
    carbonSavingsPerInr: single.carbonSavingsPerInr,
    simplePaybackYears: single.simplePaybackYears,
  };
}
