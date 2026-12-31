import type { QuantifiedFootprintSummary } from './aggregationService';
import type { HotspotItem } from '@/types';

/**
 * Dataset-driven hotspot analysis engine.
 * Identifies all 8 required campus sustainability hotspots with explicit
 * normalization caveats (never labels a building inefficient solely for total kWh).
 */
export function detectCampusHotspots(
  snapshot: QuantifiedFootprintSummary,
): HotspotItem[] {
  const hotspots: HotspotItem[] = [];

  // 1. Highest electricity-consuming building (total kWh)
  if (snapshot.electricity.highestBuilding) {
    const b = snapshot.electricity.highestBuilding;
    hotspots.push({
      id: 'hotspot-elec-highest-building',
      title: `Highest electricity-consuming building: ${b.buildingName}`,
      domain: 'electricity',
      measuredValue: b.consumptionKwh,
      measurementUnit: 'kWh',
      contributionPct: b.shareOfTotalPct,
      supportingEvidence: `${b.buildingName} (${b.buildingType}) accounts for ${b.shareOfTotalPct.toFixed(1)}% of total electricity demand across ${b.occupancyPersonDays.toLocaleString('en-IN')} occupied person-days. High total demand reflects building function/size and does not alone imply inefficiency.`,
      recommendedInvestigation:
        'Sub-meter major loads (HVAC, water heating, plug loads) and compare normalized kWh per occupied person-day and operating hours against peer buildings.',
      relevantDataset: 'campus_electricity_2027.csv',
      calculationMethodology: 'Sum of electricity_consumption_kwh grouped by building_id.',
    });
  }

  // 2. Highest electricity consumption per occupied person-day
  if (snapshot.electricity.highestIntensityBuilding) {
    const b = snapshot.electricity.highestIntensityBuilding;
    hotspots.push({
      id: 'hotspot-elec-highest-intensity',
      title: `Highest electricity intensity: ${b.buildingName}`,
      domain: 'electricity',
      measuredValue: b.kwhPerOccupiedPersonDay,
      measurementUnit: 'kWh / occupied person-day',
      contributionPct: b.shareOfTotalPct,
      supportingEvidence: `Uses ${(b.kwhPerOccupiedPersonDay ?? 0).toFixed(2)} kWh per occupied person-day (${b.consumptionKwh.toLocaleString('en-IN', { maximumFractionDigits: 0 })} kWh ÷ ${b.occupancyPersonDays.toLocaleString('en-IN')} valid occupied person-days). Estimated occupancy is not unique enrolled students, and specialized equipment loads (e.g., labs/workshops) explain higher intensity.`,
      recommendedInvestigation:
        'Inspect baseload power outside scheduled hours and check equipment/ventilation duty cycles before comparing against non-specialized spaces.',
      relevantDataset: 'campus_electricity_2027.csv',
      calculationMethodology:
        'Sum(electricity_consumption_kwh) ÷ Sum(valid estimated_daily_occupancy > 0) per building_id.',
    });
  }

  // 3. Highest electricity consumption month
  if (snapshot.electricity.highestMonth) {
    const m = snapshot.electricity.highestMonth;
    const share =
      snapshot.electricity.totalConsumptionKwh > 0
        ? (m.consumptionKwh / snapshot.electricity.totalConsumptionKwh) * 100
        : 0;
    hotspots.push({
      id: 'hotspot-elec-peak-month',
      title: `Peak electricity month: ${m.monthName}`,
      domain: 'electricity',
      measuredValue: m.consumptionKwh,
      measurementUnit: 'kWh',
      contributionPct: share,
      supportingEvidence: `${m.monthName} contributes ${share.toFixed(1)}% of electricity usage in the selected window.`,
      recommendedInvestigation:
        'Review cooling demand, academic calendar intensity, and demand-charge management during peak months.',
      relevantDataset: 'campus_electricity_2027.csv',
      calculationMethodology: 'Sum of electricity_consumption_kwh grouped by month_number.',
    });
  }

  // 4. Highest transportation emission mode
  if (snapshot.transportation.highestEmittingMode) {
    const m = snapshot.transportation.highestEmittingMode;
    hotspots.push({
      id: 'hotspot-transport-highest-mode',
      title: `Highest emitting commute mode: ${m.transportMode}`,
      domain: 'transportation',
      measuredValue: m.totalEmissionsKgCo2e,
      measurementUnit: 'kg CO2e',
      contributionPct: m.shareOfEmissionsPct,
      supportingEvidence: `${m.transportMode} (${m.modeCategory}, factor ${m.factorId ?? 'N/A'}) produces ${m.shareOfEmissionsPct?.toFixed(1) ?? 'N/A'}% of transportation emissions across ${m.totalPassengerKm.toLocaleString('en-IN', { maximumFractionDigits: 0 })} passenger-km.`,
      recommendedInvestigation:
        'Assess route optimization, occupancy improvement, lower-carbon fleet fuel options, or mode-shift incentives for shorter trips.',
      relevantDataset: 'campus_transportation_2027.csv',
      calculationMethodology:
        'daily_passenger_km × normalized factor (g CO2e/p-km ÷ 1000) grouped by mode_id.',
    });
  }

  // 5. Highest waste-generating location
  if (snapshot.waste.highestWasteLocation) {
    const l = snapshot.waste.highestWasteLocation;
    hotspots.push({
      id: 'hotspot-waste-highest-location',
      title: `Highest waste-generating location: ${l.campusLocation}`,
      domain: 'recycling',
      measuredValue: l.totalWasteKg,
      measurementUnit: 'kg',
      contributionPct: l.shareOfTotalPct,
      supportingEvidence: `${l.campusLocation} generates ${l.shareOfTotalPct.toFixed(1)}% of campus waste mass (${l.recyclingRatePct.toFixed(1)}% recycled).`,
      recommendedInvestigation:
        'Conduct a material composition audit and verify bin placement and segregation signage at high-footfall areas.',
      relevantDataset: 'campus_waste_recycling_2027.csv',
      calculationMethodology: 'Sum of total_waste_kg grouped by location_id.',
    });
  }

  // 6. Lowest recycling performance by category
  if (snapshot.waste.lowestRecyclingCategory) {
    const c = snapshot.waste.lowestRecyclingCategory;
    hotspots.push({
      id: 'hotspot-waste-lowest-category',
      title: `Lowest recycling rate category: ${c.wasteCategory}`,
      domain: 'recycling',
      measuredValue: c.recyclingRatePct,
      measurementUnit: '% recycled',
      contributionPct: c.shareOfTotalPct,
      supportingEvidence: `${c.wasteCategory} achieves a weighted recycling rate of ${c.recyclingRatePct.toFixed(1)}% (${c.recycledWasteKg.toFixed(1)} kg recycled of ${c.totalWasteKg.toFixed(1)} kg total).`,
      recommendedInvestigation:
        'Investigate contamination barriers and local recycler/composter availability for this waste stream before setting diversion targets.',
      relevantDataset: 'campus_waste_recycling_2027.csv',
      calculationMethodology:
        'Sum(recycled_waste_kg) ÷ Sum(total_waste_kg) × 100 grouped by waste_category.',
    });
  }

  // 7. Highest unrecycled waste location
  if (snapshot.waste.highestUnrecycledLocation) {
    const l = snapshot.waste.highestUnrecycledLocation;
    const shareOfUnrecycled =
      snapshot.waste.totalUnrecycledKg > 0
        ? (l.unrecycledWasteKg / snapshot.waste.totalUnrecycledKg) * 100
        : 0;
    hotspots.push({
      id: 'hotspot-waste-highest-unrecycled',
      title: `Highest unrecycled waste location: ${l.campusLocation}`,
      domain: 'recycling',
      measuredValue: l.unrecycledWasteKg,
      measurementUnit: 'kg unrecycled',
      contributionPct: shareOfUnrecycled,
      supportingEvidence: `${l.campusLocation} contributes ${shareOfUnrecycled.toFixed(1)}% of total unrecycled waste mass (${l.unrecycledWasteKg.toFixed(1)} kg).`,
      recommendedInvestigation:
        'Target source-segregation coaching and collection scheduling at this location for the largest mass-diversion impact.',
      relevantDataset: 'campus_waste_recycling_2027.csv',
      calculationMethodology: 'Sum of unrecycled_waste_kg grouped by location_id.',
    });
  }

  // 8. Largest quantified carbon source
  if (
    snapshot.electricityEmissionsKgCo2 !== null &&
    snapshot.transportationEmissionsKgCo2e !== null &&
    snapshot.totalQuantifiedEmissionsKgCo2eEstimate !== null &&
    snapshot.totalQuantifiedEmissionsKgCo2eEstimate > 0
  ) {
    const elecVal = snapshot.electricityEmissionsKgCo2;
    const transVal = snapshot.transportationEmissionsKgCo2e;
    const organicVal = snapshot.organicWasteEmissionsKgCo2e ?? 0;

    const candidates: Array<{
      label: string;
      value: number;
      domain: HotspotItem['domain'];
      dataset: string;
    }> = [
      {
        label: 'Grid Electricity (CO2 as CO2e)',
        value: elecVal,
        domain: 'electricity',
        dataset: 'campus_electricity_2027.csv + EF001',
      },
      {
        label: 'Student Transportation (CO2e)',
        value: transVal,
        domain: 'transportation',
        dataset: 'campus_transportation_2027.csv + EF002–EF007',
      },
    ];

    if (snapshot.wasteIncluded && organicVal > 0) {
      candidates.push({
        label: 'Organic Waste Treatment (user assumption)',
        value: organicVal,
        domain: 'recycling',
        dataset: 'campus_waste_recycling_2027.csv + EF008–EF009',
      });
    }

    const largest = candidates.reduce((best, curr) =>
      curr.value > best.value ? curr : best,
    );
    const share = (largest.value / snapshot.totalQuantifiedEmissionsKgCo2eEstimate) * 100;

    hotspots.push({
      id: 'hotspot-largest-carbon-source',
      title: `Largest quantified carbon source: ${largest.label}`,
      domain: largest.domain,
      measuredValue: largest.value,
      measurementUnit: 'kg CO2e estimate',
      contributionPct: share,
      supportingEvidence: `${largest.label} accounts for ${share.toFixed(1)}% of the quantified footprint (${snapshot.coverageDisclosure}).`,
      recommendedInvestigation:
        'Prioritize engineering and behavioral feasibility studies inside this primary source for the highest absolute abatement potential.',
      relevantDataset: largest.dataset,
      calculationMethodology:
        'Comparison across quantified sources; electricity CO2 is treated as CO2e contribution and non-organic waste is excluded.',
    });
  }

  return hotspots;
}
