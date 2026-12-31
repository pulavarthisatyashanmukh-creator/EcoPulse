import { useMemo } from 'react';
import {
  DEFAULT_FILTERS,
  buildCalculationTrace,
  buildWasteCategoryHeatmap,
  calculateElectricityDayTypeAverages,
  computeCampusSnapshot,
  computeMonthOverMonthDelta,
  detectCampusHotspots,
  evaluateScenario,
  filterElectricityRecords,
  filterWasteRecords,
  runSensitivityAnalysis,
  type CalculationTrace,
  type QuantifiedFootprintSummary,
  type ScenarioEvaluationResult,
  type SensitivityAnalysisResult,
  type WasteHeatmapMatrix,
  type WeekdayWeekendDailyAvg,
} from '@/calculations';
import {
  createEmissionFactorRegistry,
  type EmissionFactorRegistry,
} from '@/services';
import { useEcoPulseStore } from '@/store';
import type { HotspotItem, InsightItem, KpiCardItem, ScenarioComparisonRow } from '@/types';
import { formatCurrencyINR, formatNumber, formatPercent } from '@/utils';

export interface CampusAnalyticsViewModel {
  loadPhase: 'idle' | 'loading' | 'ready' | 'error';
  loadError: string | null;
  registry: EmissionFactorRegistry | null;
  snapshot: QuantifiedFootprintSummary | null;
  scenario: ScenarioEvaluationResult | null;
  hotspots: HotspotItem[];
  kpiCards: KpiCardItem[];
  comparisonRows: ScenarioComparisonRow[];
  insights: InsightItem[];
  electricityDayTypeAvg: WeekdayWeekendDailyAvg | null;
  wasteHeatmap: WasteHeatmapMatrix | null;
  sensitivity: SensitivityAnalysisResult | null;
  activeTrace: CalculationTrace | null;
  filterOptions: {
    buildings: Array<{ id: string; name: string; type: string }>;
    buildingTypes: string[];
    modes: Array<{ id: string; name: string }>;
    locations: Array<{ id: string; name: string }>;
    wasteCategories: string[];
  };
}

export function useCampusAnalytics(): CampusAnalyticsViewModel {
  const loadPhase = useEcoPulseStore((s) => s.loadPhase);
  const loadError = useEcoPulseStore((s) => s.loadError);
  const bundle = useEcoPulseStore((s) => s.bundle);
  const filters = useEcoPulseStore((s) => s.filters);
  const scenarioInputs = useEcoPulseStore((s) => s.scenarioInputs);
  const electricityTariffInrPerKwh = useEcoPulseStore((s) => s.electricityTariffInrPerKwh);
  const organicAssumption = useEcoPulseStore((s) => s.organicAssumption);
  const ecoScoreConfig = useEcoPulseStore((s) => s.ecoScoreConfig);
  const factorOverrides = useEcoPulseStore((s) => s.factorOverrides);
  const sensitivityPct = useEcoPulseStore((s) => s.sensitivityPct);
  const activeCalculationDrawerKpiId = useEcoPulseStore(
    (s) => s.activeCalculationDrawerKpiId,
  );

  const registry = useMemo(
    () =>
      bundle
        ? createEmissionFactorRegistry(bundle.emissionFactors, factorOverrides)
        : null,
    [bundle, factorOverrides],
  );

  const filterOptions = useMemo(() => {
    if (!bundle) {
      return {
        buildings: [],
        buildingTypes: [],
        modes: [],
        locations: [],
        wasteCategories: [],
      };
    }

    const buildingMap = new Map<string, { id: string; name: string; type: string }>();
    const buildingTypeSet = new Set<string>();
    for (const r of bundle.electricity) {
      if (!buildingMap.has(r.buildingId)) {
        buildingMap.set(r.buildingId, {
          id: r.buildingId,
          name: r.buildingName,
          type: r.buildingType,
        });
      }
      buildingTypeSet.add(r.buildingType);
    }

    const modeMap = new Map<string, { id: string; name: string }>();
    for (const r of bundle.transportation) {
      if (!modeMap.has(r.modeId)) {
        modeMap.set(r.modeId, { id: r.modeId, name: r.transportMode });
      }
    }

    const locMap = new Map<string, { id: string; name: string }>();
    const catSet = new Set<string>();
    for (const r of bundle.waste) {
      if (!locMap.has(r.locationId)) {
        locMap.set(r.locationId, { id: r.locationId, name: r.campusLocation });
      }
      catSet.add(r.wasteCategory);
    }

    return {
      buildings: [...buildingMap.values()].sort((a, b) => a.id.localeCompare(b.id)),
      buildingTypes: [...buildingTypeSet].sort(),
      modes: [...modeMap.values()].sort((a, b) => a.id.localeCompare(b.id)),
      locations: [...locMap.values()].sort((a, b) => a.id.localeCompare(b.id)),
      wasteCategories: [...catSet].sort(),
    };
  }, [bundle]);

  const snapshot = useMemo(() => {
    if (!bundle || !registry) return null;
    return computeCampusSnapshot(
      bundle,
      registry,
      filters,
      organicAssumption,
      ecoScoreConfig,
    );
  }, [bundle, registry, filters, organicAssumption, ecoScoreConfig]);

  // Full-year reference snapshot used strictly for TRUE previous-month comparison inside 2027
  const fullYearSnapshot = useMemo(() => {
    if (!bundle || !registry || filters.month === null || filters.month <= 1) return null;
    return computeCampusSnapshot(
      bundle,
      registry,
      {
        ...DEFAULT_FILTERS,
        dayType: filters.dayType,
        buildingId: filters.buildingId,
        buildingType: filters.buildingType,
        modeId: filters.modeId,
        locationId: filters.locationId,
        wasteCategory: filters.wasteCategory,
      },
      organicAssumption,
      ecoScoreConfig,
    );
  }, [bundle, registry, filters, organicAssumption, ecoScoreConfig]);

  const electricityDayTypeAvg = useMemo(() => {
    if (!bundle) return null;
    const filtered = filterElectricityRecords(bundle.electricity, filters);
    return calculateElectricityDayTypeAverages(filtered);
  }, [bundle, filters]);

  const wasteHeatmap = useMemo(() => {
    if (!bundle) return null;
    const filtered = filterWasteRecords(bundle.waste, filters);
    return buildWasteCategoryHeatmap(filtered);
  }, [bundle, filters]);

  const scenario = useMemo(() => {
    if (!snapshot || !registry) return null;
    return evaluateScenario(
      snapshot,
      registry,
      scenarioInputs,
      electricityTariffInrPerKwh,
      ecoScoreConfig,
    );
  }, [snapshot, registry, scenarioInputs, electricityTariffInrPerKwh, ecoScoreConfig]);

  const hotspots = useMemo(
    () => (snapshot ? detectCampusHotspots(snapshot) : []),
    [snapshot],
  );

  const sensitivity = useMemo(
    () =>
      snapshot && registry
        ? runSensitivityAnalysis(snapshot, registry, sensitivityPct)
        : null,
    [snapshot, registry, sensitivityPct],
  );

  const activeTrace = useMemo(() => {
    if (!activeCalculationDrawerKpiId || !snapshot || !scenario || !registry) {
      return null;
    }
    return buildCalculationTrace(
      activeCalculationDrawerKpiId,
      snapshot,
      scenario,
      registry,
      filters,
      ecoScoreConfig,
      factorOverrides,
    );
  }, [
    activeCalculationDrawerKpiId,
    snapshot,
    scenario,
    registry,
    filters,
    ecoScoreConfig,
    factorOverrides,
  ]);

  const kpiCards = useMemo<KpiCardItem[]>(() => {
    if (!snapshot || !scenario) return [];
    const scopePrefix = snapshot.isPartialPeriod ? 'Selected-Period' : 'Annual';
    const hasScenario =
      scenarioInputs.electricityReductionPct > 0 ||
      scenarioInputs.greenCommutingShiftPct > 0 ||
      scenarioInputs.recyclingIncreasePct > 0;

    // True previous-month deltas ONLY when a specific month 2..12 is selected
    const momFootprint =
      fullYearSnapshot && filters.month && filters.month > 1
        ? computeMonthOverMonthDelta(
            filters.month,
            fullYearSnapshot.electricity.monthly.map((m) => {
              const t = fullYearSnapshot.transportation.monthly.find(
                (tm) => tm.monthNumber === m.monthNumber,
              );
              return {
                monthNumber: m.monthNumber,
                monthName: m.monthName,
                value:
                  m.emissionsKgCo2 !== null && t?.totalEmissionsKgCo2e !== null && t
                    ? m.emissionsKgCo2 + t.totalEmissionsKgCo2e
                    : null,
              };
            }),
          )
        : null;

    const momRecycling =
      fullYearSnapshot && filters.month && filters.month > 1
        ? computeMonthOverMonthDelta(
            filters.month,
            fullYearSnapshot.waste.monthly.map((m) => ({
              monthNumber: m.monthNumber,
              monthName: m.monthName,
              value: m.recyclingRatePct,
            })),
          )
        : null;

    return [
      {
        id: 'total-co2e',
        label: `Estimated Quantified ${scopePrefix} Carbon Footprint`,
        value:
          snapshot.totalQuantifiedEmissionsKgCo2eEstimate !== null
            ? formatNumber(snapshot.totalQuantifiedEmissionsKgCo2eEstimate / 1000, 2)
            : 'Unavailable',
        unit:
          snapshot.totalQuantifiedEmissionsKgCo2eEstimate !== null
            ? 'tCO2e est.'
            : undefined,
        subtitle: snapshot.coverageDisclosure,
        domain: 'overall',
        status:
          snapshot.totalQuantifiedEmissionsKgCo2eEstimate !== null
            ? 'calculated'
            : 'pending',
        badgeText: snapshot.wasteIncluded ? 'Incl. Organic Assumption' : 'Excl. Waste',
        deltaLabel: momFootprint && momFootprint.deltaPct !== null
          ? `${momFootprint.deltaPct >= 0 ? '+' : ''}${momFootprint.deltaPct.toFixed(1)}% vs ${momFootprint.previousMonthName.slice(0, 3)}`
          : snapshot.totalQuantifiedEmissionsKgCo2eEstimate !== null
            ? `${formatNumber(snapshot.totalQuantifiedEmissionsKgCo2eEstimate, 1)} kg`
            : undefined,
        disclosure: `Sum of Grid Electricity (kWh × EF001 ${registry?.getNumericFactor('EF001') ?? 'N/A'} kg CO2/kWh treated as CO2e) + Student Transportation (daily_passenger_km × EF002–EF007 normalized to kg CO2e)${snapshot.wasteIncluded ? ' + user-specified organic waste treatment (EF008/EF009)' : ''}. Non-organic waste CO2e is excluded.`,
      },
      {
        id: 'recycling-rate',
        label: 'Recycling Rate',
        value: formatPercent(snapshot.waste.overallRecyclingRatePct, 2),
        unit: 'weighted mass',
        subtitle: `${formatNumber(snapshot.waste.totalRecycledKg, 2)} kg recycled of ${formatNumber(snapshot.waste.totalWasteKg, 2)} kg total.`,
        domain: 'recycling',
        status: 'calculated',
        badgeText: 'Mass Only · EF010–014 Unassigned',
        deltaLabel: momRecycling
          ? `${momRecycling.deltaAbsolute >= 0 ? '+' : ''}${momRecycling.deltaAbsolute.toFixed(1)} pp vs ${momRecycling.previousMonthName.slice(0, 3)}`
          : undefined,
        disclosure:
          'Calculated strictly as Sum(recycled_waste_kg) ÷ Sum(total_waste_kg) × 100. Row-level percentages are never averaged. No CO2e factors are assigned to Paper, Plastic, Glass, Metal, or Other / Mixed streams.',
      },
      {
        id: 'projected-savings',
        label: `Potential ${scopePrefix} Carbon Savings`,
        value:
          scenario.totalEmissionsAvoidedKgCo2e !== null
            ? formatNumber(scenario.totalEmissionsAvoidedKgCo2e / 1000, 2)
            : 'Unavailable',
        unit: 'tCO2e est.',
        subtitle: hasScenario
          ? `Electricity (-${scenarioInputs.electricityReductionPct}%) & green commute (+${scenarioInputs.greenCommutingShiftPct}% shift) applied.`
          : 'Adjust Scenario Simulator sliders to quantify avoided emissions.',
        domain: 'overall',
        status: 'calculated',
        badgeText: hasScenario ? 'Scenario Active' : 'Baseline (0%)',
        deltaLabel:
          scenario.totalEmissionsAvoidedKgCo2e !== null
            ? `${formatNumber(scenario.totalEmissionsAvoidedKgCo2e, 1)} kg`
            : undefined,
        disclosure:
          'Combines electricity kWh avoided × EF001 plus private vehicle passenger-km (Car/Two-wheeler) shifted to shared bus proxy (EF002 = 46 g/p-km). Recycling diversion is tracked as mass only.',
      },
      {
        id: 'per-student-impact',
        label: 'Per-Student Environmental Impact',
        value:
          snapshot.perStudentEmissionsKgCo2eEstimate !== null
            ? formatNumber(snapshot.perStudentEmissionsKgCo2eEstimate, 2)
            : 'Unavailable',
        unit: 'kg CO2e / student',
        subtitle: `Validated enrolled population: ${snapshot.enrolledPopulation ? formatNumber(snapshot.enrolledPopulation, 0) : 'N/A'} students.`,
        domain: 'transportation',
        status: snapshot.perStudentEmissionsKgCo2eEstimate !== null ? 'calculated' : 'pending',
        badgeText: snapshot.isPartialPeriod ? snapshot.periodLabel : 'Full Year 2027',
        disclosure:
          'Quantified footprint ÷ validated enrolled student population (summed across distinct modes on a single complete date, verified equal to 2,000 across all 365 dates — never summed over 365 days).',
      },
      {
        id: 'cost-efficiency',
        label: `Potential ${scopePrefix} Electricity Bill Savings`,
        value: formatCurrencyINR(scenario.estimatedElectricityBillSavingsInr),
        unit: 'illustrative',
        subtitle: `Editable assumption: ₹${formatNumber(electricityTariffInrPerKwh, 2)}/kWh (no tariff in dataset).`,
        domain: 'electricity',
        status: 'calculated',
        badgeText: 'Editable Assumption',
        deltaLabel: `${formatNumber(scenario.electricitySavedKwh, 0)} kWh saved`,
        disclosure:
          'Electricity kWh avoided × user-editable illustrative tariff (default INR 8/kWh). Not an actual campus electricity tariff; edit anytime inside Scenario Simulator.',
      },
      {
        id: 'campus-ecoscore',
        label: 'Campus EcoScore',
        value:
          snapshot.ecoScore.score !== null
            ? formatNumber(snapshot.ecoScore.score, 1)
            : '—',
        unit: '/ 100',
        subtitle: 'Internal EcoPulse indicator (Energy 40%, Mobility 35%, Waste 25%).',
        domain: 'overall',
        status: snapshot.ecoScore.status === 'calculated' ? 'calculated' : 'pending',
        badgeText: `Internal · ${snapshot.ecoScore.rating}`,
        disclosure:
          'Weighted composite of energy intensity (kWh/occupied person-day), green commuting share (by p-km), and weighted recycling rate against configurable internal EcoPulse benchmarks. Not an official external rating.',
      },
    ];
  }, [
    snapshot,
    scenario,
    fullYearSnapshot,
    filters.month,
    scenarioInputs,
    electricityTariffInrPerKwh,
    registry,
  ]);

  const comparisonRows = useMemo<ScenarioComparisonRow[]>(() => {
    if (!snapshot || !scenario) return [];
    return [
      {
        id: 'cmp-electricity',
        metric: 'Grid Electricity Emissions',
        unit: 'kg CO2 (as CO2e)',
        domain: 'electricity',
        baselineLabel:
          scenario.baselineElectricityEmissionsKgCo2 !== null
            ? `${formatNumber(scenario.baselineElectricityEmissionsKgCo2, 1)} kg CO2`
            : 'Unavailable',
        proposedLabel:
          scenario.projectedElectricityEmissionsKgCo2 !== null
            ? `${formatNumber(scenario.projectedElectricityEmissionsKgCo2, 1)} kg CO2`
            : 'Unavailable',
        deltaLabel:
          scenario.electricityEmissionsAvoidedKgCo2 !== null &&
          scenario.electricityEmissionsAvoidedKgCo2 > 0
            ? `−${formatNumber(scenario.electricityEmissionsAvoidedKgCo2, 1)} kg`
            : '0 kg',
        status: 'calculated',
        note: `EF001 (${registry?.getNumericFactor('EF001') ?? 'N/A'} kg CO2/kWh).`,
      },
      {
        id: 'cmp-transport',
        metric: 'Student Commute Emissions',
        unit: 'kg CO2e',
        domain: 'transportation',
        baselineLabel:
          scenario.baselineTransportEmissionsKgCo2e !== null
            ? `${formatNumber(scenario.baselineTransportEmissionsKgCo2e, 1)} kg CO2e`
            : 'Unavailable',
        proposedLabel:
          scenario.projectedTransportEmissionsKgCo2e !== null
            ? `${formatNumber(scenario.projectedTransportEmissionsKgCo2e, 1)} kg CO2e`
            : 'Unavailable',
        deltaLabel:
          scenario.transportEmissionsAvoidedKgCo2e !== null &&
          scenario.transportEmissionsAvoidedKgCo2e > 0
            ? `−${formatNumber(scenario.transportEmissionsAvoidedKgCo2e, 1)} kg`
            : '0 kg',
        status: 'calculated',
        note: 'EF002–EF007; shifts private vehicle p-km to shared bus proxy.',
      },
      {
        id: 'cmp-organic',
        metric: 'Organic Waste Treatment CO2e',
        unit: 'kg CO2e',
        domain: 'recycling',
        baselineLabel: snapshot.wasteIncluded
          ? `${formatNumber(snapshot.organicWasteEmissionsKgCo2e ?? 0, 1)} kg CO2e`
          : 'Not quantified',
        proposedLabel: snapshot.wasteIncluded
          ? `${formatNumber(snapshot.organicWasteEmissionsKgCo2e ?? 0, 1)} kg CO2e`
          : 'Not quantified',
        deltaLabel: snapshot.wasteIncluded ? 'Assumption' : 'Unavailable',
        status: snapshot.wasteIncluded ? 'assumption' : 'unavailable',
        note: snapshot.wasteIncluded
          ? `User split: ${formatNumber(snapshot.waste.organicTreatment.compostedOrganicKg, 0)} kg compost / ${formatNumber(snapshot.waste.organicTreatment.landfilledOrganicKg, 0)} kg landfill.`
          : 'Enable optional organic treatment assumptions in Scenario Simulator.',
      },
      {
        id: 'cmp-non-organic',
        metric: 'Recycling Diversion (Mass Only)',
        unit: '% recycled',
        domain: 'recycling',
        baselineLabel: formatPercent(scenario.baselineRecyclingRatePct, 2),
        proposedLabel: formatPercent(scenario.projectedRecyclingRatePct, 2),
        deltaLabel:
          scenario.additionalDivertedWasteKg > 0
            ? `+${formatNumber(scenario.additionalDivertedWasteKg, 1)} kg`
            : '0 kg',
        status: 'unavailable',
        note: 'EF010–EF014 are NOT_ASSIGNED; CO2e is not fabricated.',
      },
    ];
  }, [snapshot, scenario, registry]);

  const insights = useMemo<InsightItem[]>(() => {
    if (!bundle || !snapshot) return [];
    const items: InsightItem[] = [];
    const qr = bundle.qualityReport;

    items.push({
      id: 'ins-coverage',
      title: 'Quantified footprint scope boundary',
      category: 'overall',
      severity: snapshot.wasteIncluded ? 'info' : 'caution',
      summary: snapshot.coverageDisclosure,
      tag: 'Coverage',
    });

    if (snapshot.electricity.highestBuilding) {
      items.push({
        id: 'ins-elec-peak',
        title: `${snapshot.electricity.highestBuilding.buildingName} leads total electricity demand`,
        category: 'electricity',
        severity: 'opportunity',
        summary: `Accounts for ${formatPercent(snapshot.electricity.highestBuilding.shareOfTotalPct, 1)} (${formatNumber(snapshot.electricity.highestBuilding.consumptionKwh, 0)} kWh). Total consumption reflects building role and size, not efficiency alone.`,
        tag: 'Electricity',
      });
    }

    if (snapshot.transportation.highestEmittingMode) {
      const m = snapshot.transportation.highestEmittingMode;
      items.push({
        id: 'ins-trans-peak',
        title: `${m.transportMode} is the largest commute emission source`,
        category: 'transportation',
        severity: 'info',
        summary: `${m.shareOfEmissionsPct !== null ? formatPercent(m.shareOfEmissionsPct, 1) : 'N/A'} of transport CO2e across ${formatNumber(m.totalPassengerKm, 0)} p-km. Green share is ${formatPercent(snapshot.transportation.greenCommuteShareByPassengerKmPct, 1)} by p-km.`,
        tag: 'Mobility',
      });
    }

    items.push({
      id: 'ins-data-quality',
      title: `${formatNumber(qr.totalValidRecords, 0)} valid rows loaded across 4 CSVs`,
      category: 'recycling',
      severity: qr.totalInvalidRecords === 0 ? 'info' : 'caution',
      summary: `${qr.unassignedEmissionFactors.length} waste material factors remain NOT_ASSIGNED. Leading blank line in factors CSV handled safely.`,
      tag: 'Data Quality',
    });

    return items;
  }, [bundle, snapshot]);

  return {
    loadPhase,
    loadError,
    registry,
    snapshot,
    scenario,
    hotspots,
    kpiCards,
    comparisonRows,
    insights,
    electricityDayTypeAvg,
    wasteHeatmap,
    sensitivity,
    activeTrace,
    filterOptions,
  };
}
