/**
 * PHASE 9 — CLIENT-SIDE PDF SUSTAINABILITY REPORT SERVICE
 * ---------------------------------------------------------------------------
 * Generates competition-grade Executive Summary and Complete Audit PDF reports
 * entirely in the browser using lazily imported `jsPDF` and `jspdf-autotable`.
 *
 * Font note: jsPDF's built-in Helvetica font does not include the Indian Rupee
 * glyph (₹), so all PDF monetary values use `INR <en-IN formatted amount>`.
 */

import type { QuantifiedFootprintSummary, ScenarioEvaluationResult } from '@/calculations';
import type {
  BudgetOptimizationResult,
  TargetOptimizationResult,
} from '@/optimization';
import type {
  SustainabilityRecommendation,
  TargetGapAnalysisResult,
  TrackedAction,
} from '@/recommendations';
import type { EmissionFactorRegistry } from './emissionFactorService';
import { PROJECT_META } from '@/data/constants';

export type ReportVariant = 'executive' | 'complete';

export interface ReportSnapshotPayload {
  campusName: string;
  reportingPeriod: string;
  generatedAt: string;
  tariffInrPerKwh: number;
  snapshot: QuantifiedFootprintSummary;
  scenario: ScenarioEvaluationResult;
  targetResult: TargetOptimizationResult;
  budgetResult: BudgetOptimizationResult;
  gapAnalysis: TargetGapAnalysisResult;
  recommendations: SustainabilityRecommendation[];
  trackedActions: TrackedAction[];
  registry: EmissionFactorRegistry;
  hasCustomDatasets?: boolean;
  hasUserOverrides?: boolean;
}

export interface ReportPreview {
  variant: ReportVariant;
  fileName: string;
  headlineMetrics: Array<{ label: string; value: string }>;
  sections: string[];
  disclosure: string;
}

export interface GeneratePdfResult {
  fileName: string;
  pageCount: number;
  byteLength: number;
}

export const PDF_DISCLOSURE_STATEMENT =
  'Notice: Activity records are synthetic 2027 demonstration data (not measured ANITS campus readings). Investment costs and intervention effectiveness are illustrative planning assumptions. Waste CO2e is excluded by default because EF010–EF014 are NOT_ASSIGNED and organic treatment pathways are not reported in the base CSV.';

const BRAND_PRIMARY: [number, number, number] = [6, 78, 59]; // #064E3B
const BRAND_ACCENT: [number, number, number] = [16, 185, 129]; // #10B981
const BRAND_DARK: [number, number, number] = [20, 45, 39]; // #142D27
const TEXT_MUTED: [number, number, number] = [90, 108, 103];
const SURFACE_SOFT: [number, number, number] = [245, 248, 247]; // #F5F8F7
const BORDER_SUBTLE: [number, number, number] = [214, 224, 220];

export function formatPdfNum(value: number | null | undefined, decimals = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'N/A';
  return value.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatPdfInr(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'N/A';
  const rounded = Math.round(value);
  return `INR ${rounded.toLocaleString('en-IN')}`;
}

export function getReportFileName(
  variant: ReportVariant,
  reportingPeriod: string,
  generatedAt: string,
): string {
  const safePeriod = reportingPeriod.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || '2027';
  const datePart = generatedAt.slice(0, 10).replace(/[^0-9-]/g, '') || '2027-01-01';
  const suffix = variant === 'executive' ? 'executive-summary' : 'complete-audit';
  return `ecopulse-${safePeriod}-${suffix}-${datePart}.pdf`;
}

export function buildReportPreview(
  payload: ReportSnapshotPayload,
  variant: ReportVariant,
): ReportPreview {
  const { snapshot, scenario, targetResult, budgetResult, gapAnalysis } = payload;
  const footprintTonnes =
    snapshot.totalQuantifiedEmissionsKgCo2eEstimate !== null
      ? `${formatPdfNum(snapshot.totalQuantifiedEmissionsKgCo2eEstimate / 1000, 2)} tCO2e`
      : 'Unavailable';
  const scenarioAvoided =
    scenario.totalEmissionsAvoidedKgCo2e !== null
      ? `${formatPdfNum(scenario.totalEmissionsAvoidedKgCo2e / 1000, 2)} tCO2e`
      : '0.00 tCO2e';
  const targetStatus = targetResult.status.replace(/_/g, ' ');
  const budgetSavings = budgetResult.selectedPortfolio
    ? `${formatPdfNum(budgetResult.selectedPortfolio.totalQuantifiedSavingsKgCo2e / 1000, 2)} tCO2e`
    : 'None';

  const executiveSections = [
    'Executive header, active dataset status & scope disclosure',
    'Quantified sustainability KPIs & EcoScore summary',
    'Baseline vs. active Scenario Simulator comparison',
    `Reverse Carbon Target (${targetResult.targetReductionPct}% — ${targetStatus}) & Budget Optimizer snapshot`,
    'Top prioritized recommendations & target gap summary',
  ];

  const completeSections = [
    ...executiveSections,
    'Electricity consumption & building-level emissions breakdown',
    'Transportation mode-wise passenger-km & emissions audit',
    'Waste generation, weighted recycling rate & material coverage',
    'Selected investment portfolio & attributed incremental savings',
    'Tracked implementation actions & roadmap status',
    `Complete emission factor registry (${payload.registry.all.length} records, including NOT_ASSIGNED factors)`,
    'Methodology boundaries, assumptions & disclosures',
  ];

  return {
    variant,
    fileName: getReportFileName(variant, payload.reportingPeriod, payload.generatedAt),
    headlineMetrics: [
      { label: 'Quantified Footprint', value: footprintTonnes },
      { label: 'Recycling Rate (Mass)', value: `${formatPdfNum(snapshot.waste.overallRecyclingRatePct, 2)}%` },
      { label: 'Scenario Avoided', value: scenarioAvoided },
      { label: 'Budget Portfolio Savings', value: budgetSavings },
      { label: 'Target Gap Status', value: gapAnalysis.classification.replace(/_/g, ' ') },
      { label: 'EcoScore (Internal)', value: snapshot.ecoScore.score !== null ? `${formatPdfNum(snapshot.ecoScore.score, 1)} / 100` : 'N/A' },
    ],
    sections: variant === 'executive' ? executiveSections : completeSections,
    disclosure: PDF_DISCLOSURE_STATEMENT,
  };
}

function addSectionHeading(
  doc: import('jspdf').jsPDF,
  title: string,
  subtitle: string | undefined,
  y: number,
  margin: number,
  pageWidth: number,
): number {
  let cursor = y;
  if (cursor > 260) {
    doc.addPage();
    cursor = 20;
  }
  doc.setFillColor(...BRAND_ACCENT);
  doc.rect(margin, cursor - 3.6, 2.2, 5.2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(...BRAND_DARK);
  doc.text(title, margin + 4.5, cursor);
  cursor += 2;
  doc.setDrawColor(...BORDER_SUBTLE);
  doc.setLineWidth(0.25);
  doc.line(margin, cursor, pageWidth - margin, cursor);
  if (subtitle) {
    cursor += 4.2;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...TEXT_MUTED);
    const wrapped = doc.splitTextToSize(subtitle, pageWidth - margin * 2);
    doc.text(wrapped, margin, cursor);
    cursor += wrapped.length * 3.4;
  } else {
    cursor += 2;
  }
  return cursor + 1.5;
}

export async function generateSustainabilityPdf(
  payload: ReportSnapshotPayload,
  variant: ReportVariant,
  options?: { saveFile?: boolean },
): Promise<GeneratePdfResult> {
  const saveFile = options?.saveFile ?? true;
  const [{ jsPDF }, autoTableModule] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const autoTable = autoTableModule.default;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const fileName = getReportFileName(variant, payload.reportingPeriod, payload.generatedAt);

  // Header Banner
  doc.setFillColor(...BRAND_PRIMARY);
  doc.rect(0, 0, pageWidth, 29, 'F');
  doc.setFillColor(...BRAND_ACCENT);
  doc.rect(0, 29, pageWidth, 1.4, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(255, 255, 255);
  doc.text('EcoPulse', margin, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(220, 240, 233);
  doc.text(PROJECT_META.fullTitle, margin, 17.5);
  doc.setFontSize(8);
  doc.text(
    `${variant === 'executive' ? 'Executive Sustainability Summary' : 'Complete Sustainability Audit Report'}  |  ${payload.campusName}  |  ${payload.reportingPeriod}`,
    margin,
    23.5,
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(205, 232, 222);
  doc.text(`Generated: ${payload.generatedAt.slice(0, 19).replace('T', ' ')} UTC`, pageWidth - margin, 12, {
    align: 'right',
  });
  doc.text(`${PROJECT_META.team} (${PROJECT_META.teamId})`, pageWidth - margin, 17.5, {
    align: 'right',
  });
  doc.text(`${PROJECT_META.event} | ${PROJECT_META.institution}`, pageWidth - margin, 23.5, {
    align: 'right',
  });

  // Disclosure strip
  let y = 35;
  doc.setFillColor(...SURFACE_SOFT);
  doc.setDrawColor(...BORDER_SUBTLE);
  doc.roundedRect(margin, y, contentWidth, 14, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...BRAND_DARK);
  const disclosureLines = doc.splitTextToSize(PDF_DISCLOSURE_STATEMENT, contentWidth - 6);
  doc.text(disclosureLines, margin + 3, y + 4.3);
  y += 18.5;

  const flags: string[] = [];
  if (payload.hasCustomDatasets) flags.push('Custom imported dataset active');
  if (payload.hasUserOverrides) flags.push('User emission factor override(s) active');
  if (flags.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(180, 83, 9);
    doc.text(`Configuration Note: ${flags.join(' | ')}`, margin, y);
    y += 5;
  }

  // Helper to safely extract last autoTable Y
  const nextY = (fallback: number): number => {
    const withTable = doc as unknown as { lastAutoTable?: { finalY?: number } };
    return (withTable.lastAutoTable?.finalY ?? fallback) + 7;
  };

  // SECTION 1 — Executive KPI Summary
  y = addSectionHeading(
    doc,
    '1. Executive Sustainability KPIs',
    'Derived strictly from the active validated dataset and emission factor registry (waste CO2e excluded by default).',
    y,
    margin,
    pageWidth,
  );

  const { snapshot, scenario, targetResult, budgetResult, gapAnalysis } = payload;
  const kpiCards = [
    [
      'Quantified Carbon Footprint',
      snapshot.totalQuantifiedEmissionsKgCo2eEstimate !== null
        ? `${formatPdfNum(snapshot.totalQuantifiedEmissionsKgCo2eEstimate / 1000, 2)} tCO2e (${formatPdfNum(snapshot.totalQuantifiedEmissionsKgCo2eEstimate, 1)} kg)`
        : 'Unavailable',
    ],
    [
      'Electricity Emissions (EF001)',
      snapshot.electricityEmissionsKgCo2 !== null
        ? `${formatPdfNum(snapshot.electricityEmissionsKgCo2 / 1000, 2)} tCO2 (${formatPdfNum(snapshot.electricity.totalConsumptionKwh, 0)} kWh)`
        : 'Unavailable',
    ],
    [
      'Transportation Emissions (EF002–EF007)',
      snapshot.transportationEmissionsKgCo2e !== null
        ? `${formatPdfNum(snapshot.transportationEmissionsKgCo2e / 1000, 2)} tCO2e (${formatPdfNum(snapshot.transportation.totalPassengerKm, 0)} p-km)`
        : 'Unavailable',
    ],
    [
      'Per-Student Quantified Impact',
      snapshot.perStudentEmissionsKgCo2eEstimate !== null
        ? `${formatPdfNum(snapshot.perStudentEmissionsKgCo2eEstimate, 2)} kg CO2e / student (${formatPdfNum(snapshot.enrolledPopulation, 0)} enrolled)`
        : 'Unavailable',
    ],
    [
      'Weighted Recycling Rate (Mass Only)',
      `${formatPdfNum(snapshot.waste.overallRecyclingRatePct, 2)}% (${formatPdfNum(snapshot.waste.totalRecycledKg, 1)} / ${formatPdfNum(snapshot.waste.totalWasteKg, 1)} kg)`,
    ],
    [
      'Campus EcoScore (Internal Index)',
      snapshot.ecoScore.score !== null
        ? `${formatPdfNum(snapshot.ecoScore.score, 1)} / 100 (${snapshot.ecoScore.rating})`
        : 'Pending',
    ],
  ];

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Metric', 'Active Period Value']],
    body: kpiCards,
    theme: 'grid',
    headStyles: { fillColor: BRAND_PRIMARY, textColor: 255, fontSize: 8.2 },
    bodyStyles: { fontSize: 8, textColor: BRAND_DARK },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 74 } },
  });
  y = nextY(y + 40);

  // SECTION 2 — Scenario Simulator Comparison
  y = addSectionHeading(
    doc,
    '2. Baseline vs. Active Scenario Simulator',
    `Electricity tariff assumption: ${formatPdfInr(payload.tariffInrPerKwh)} / kWh (editable illustrative assumption).`,
    y,
    margin,
    pageWidth,
  );

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Category', 'Baseline', 'Projected', 'Change / Savings']],
    body: [
      [
        'Grid Electricity (CO2 as CO2e)',
        `${formatPdfNum(scenario.baselineElectricityEmissionsKgCo2, 1)} kg`,
        `${formatPdfNum(scenario.projectedElectricityEmissionsKgCo2, 1)} kg`,
        `-${formatPdfNum(scenario.electricityEmissionsAvoidedKgCo2, 1)} kg (${formatPdfNum(scenario.electricitySavedKwh, 0)} kWh)`,
      ],
      [
        'Student Transportation (CO2e)',
        `${formatPdfNum(scenario.baselineTransportEmissionsKgCo2e, 1)} kg`,
        `${formatPdfNum(scenario.projectedTransportEmissionsKgCo2e, 1)} kg`,
        `-${formatPdfNum(scenario.transportEmissionsAvoidedKgCo2e, 1)} kg`,
      ],
      [
        'Combined Quantified Footprint',
        `${formatPdfNum(scenario.baselineCombinedEmissionsKgCo2e, 1)} kg`,
        `${formatPdfNum(scenario.projectedCombinedEmissionsKgCo2e, 1)} kg`,
        `-${formatPdfNum(scenario.totalEmissionsAvoidedKgCo2e, 1)} kg (${formatPdfNum(scenario.overallReductionPct, 2)}%)`,
      ],
      [
        'Illustrative Electricity Bill Savings',
        '—',
        '—',
        formatPdfInr(scenario.estimatedElectricityBillSavingsInr),
      ],
      [
        'Recycling Rate (Mass Only, No CO2e)',
        `${formatPdfNum(scenario.baselineRecyclingRatePct, 2)}%`,
        `${formatPdfNum(scenario.projectedRecyclingRatePct, 2)}%`,
        `+${formatPdfNum(scenario.additionalDivertedWasteKg, 1)} kg diverted`,
      ],
    ],
    theme: 'striped',
    headStyles: { fillColor: BRAND_PRIMARY, textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 7.8, textColor: BRAND_DARK },
  });
  y = nextY(y + 38);

  // SECTION 3 — Target Planner & Budget Optimizer Snapshot
  y = addSectionHeading(
    doc,
    '3. Reverse Target Planner, Budget Optimizer & Target Gap',
    'Deterministic constrained optimization results derived from active datasets and illustrative intervention assumptions.',
    y,
    margin,
    pageWidth,
  );

  const selectedBudget = budgetResult.selectedPortfolio;
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Decision Module', 'Active Goal / Setting', 'Key Result']],
    body: [
      [
        'Reverse Carbon Target Planner',
        `${targetResult.targetReductionPct}% target (${targetResult.evaluatedCandidatesCount} combos)`,
        `${targetResult.status.replace(/_/g, ' ')} — Max ${formatPdfNum(targetResult.maxAchievableReductionPct, 2)}% (${formatPdfNum(targetResult.maxAchievableSavingsKgCo2e, 0)} kg)`,
      ],
      [
        'Budget Optimizer',
        `${formatPdfInr(budgetResult.availableBudgetInr)} (${budgetResult.objective})`,
        selectedBudget
          ? `${selectedBudget.selectedIds.length} actions | ${formatPdfInr(selectedBudget.totalCostInr)} | ${formatPdfNum(selectedBudget.totalQuantifiedSavingsKgCo2e, 1)} kg (${formatPdfNum(selectedBudget.reductionPct, 2)}%)`
          : budgetResult.infeasibilityReason ?? 'No feasible portfolio',
      ],
      [
        'Target Gap Analysis',
        gapAnalysis.classification.replace(/_/g, ' '),
        `Catalog max ${formatPdfNum(gapAnalysis.catalogMaxPct, 2)}% | Remaining gap ${formatPdfNum(gapAnalysis.remainingCatalogPctPointGap, 2)} pp (${formatPdfNum(gapAnalysis.remainingCatalogCarbonGapKgCo2e, 0)} kg)`,
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: BRAND_PRIMARY, textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 7.7, textColor: BRAND_DARK },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 46 } },
  });
  y = nextY(y + 30);

  // SECTION 4 — Top Recommendations
  y = addSectionHeading(
    doc,
    '4. Top Prioritized Recommendations',
    'Ranked deterministically by priority band; standalone recommendation savings are NOT summed due to potential overlap.',
    y,
    margin,
    pageWidth,
  );

  const recSlice = variant === 'executive' ? payload.recommendations.slice(0, 6) : payload.recommendations;
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Title', 'Category', 'Priority', 'Est. Cost', 'Est. Savings']],
    body: recSlice.map((r) => [
      r.title,
      r.category,
      r.priority,
      r.estimatedCostInr !== null ? formatPdfInr(r.estimatedCostInr) : 'Audit Req.',
      r.estimatedAnnualCarbonSavingsKgCo2e !== null
        ? `${formatPdfNum(r.estimatedAnnualCarbonSavingsKgCo2e, 0)} kg`
        : r.additionalWasteDiversionKg !== null
          ? `${formatPdfNum(r.additionalWasteDiversionKg, 0)} kg waste`
          : 'Unquantified',
    ]),
    theme: 'striped',
    headStyles: { fillColor: BRAND_PRIMARY, textColor: 255, fontSize: 7.8 },
    bodyStyles: { fontSize: 7.2, textColor: BRAND_DARK },
    columnStyles: { 0: { cellWidth: 70 } },
  });

  // COMPLETE REPORT EXTRA SECTIONS
  if (variant === 'complete') {
    doc.addPage();
    y = 20;

    y = addSectionHeading(
      doc,
      '5. Electricity Consumption by Building',
      'Total kWh, share of total load, and CO2 emissions (EF001). Total demand reflects building size and function, not efficiency alone.',
      y,
      margin,
      pageWidth,
    );

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['ID', 'Building', 'Type', 'Consumption (kWh)', 'Share %', 'kWh / Occ. Day', 'CO2 (kg)']],
      body: snapshot.electricity.byBuilding.map((b) => [
        b.buildingId,
        b.buildingName,
        b.buildingType,
        formatPdfNum(b.consumptionKwh, 1),
        `${formatPdfNum(b.shareOfTotalPct, 1)}%`,
        formatPdfNum(b.kwhPerOccupiedPersonDay, 2),
        formatPdfNum(b.emissionsKgCo2, 1),
      ]),
      theme: 'striped',
      headStyles: { fillColor: [217, 119, 6], textColor: 255, fontSize: 7.5 },
      bodyStyles: { fontSize: 7.2, textColor: BRAND_DARK },
    });
    y = nextY(y + 45);

    y = addSectionHeading(
      doc,
      '6. Transportation Mode Breakdown',
      'Daily passenger-km is the primary activity basis; gram-based factors (EF002–EF005) are divided by 1,000.',
      y,
      margin,
      pageWidth,
    );

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['ID', 'Mode', 'Category', 'Passenger-km', 'Emissions (kg CO2e)', 'Share %']],
      body: snapshot.transportation.byMode.map((m) => [
        m.modeId,
        m.transportMode,
        m.modeCategory,
        formatPdfNum(m.totalPassengerKm, 0),
        formatPdfNum(m.totalEmissionsKgCo2e, 1),
        m.shareOfEmissionsPct !== null ? `${formatPdfNum(m.shareOfEmissionsPct, 1)}%` : 'N/A',
      ]),
      theme: 'striped',
      headStyles: { fillColor: [37, 99, 235], textColor: 255, fontSize: 7.5 },
      bodyStyles: { fontSize: 7.2, textColor: BRAND_DARK },
    });
    y = nextY(y + 40);

    y = addSectionHeading(
      doc,
      '7. Waste & Recycling by Category (Mass Only)',
      'Weighted recycling rate = Sum(recycled kg) / Sum(total kg) × 100. EF010–EF014 are NOT_ASSIGNED; zero CO2e is NOT assumed.',
      y,
      margin,
      pageWidth,
    );

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Category', 'Total (kg)', 'Recycled (kg)', 'Unrecycled (kg)', 'Weighted Rate %']],
      body: snapshot.waste.byCategory.map((c) => [
        c.wasteCategory,
        formatPdfNum(c.totalWasteKg, 2),
        formatPdfNum(c.recycledWasteKg, 2),
        formatPdfNum(c.unrecycledWasteKg, 2),
        `${formatPdfNum(c.recyclingRatePct, 2)}%`,
      ]),
      theme: 'striped',
      headStyles: { fillColor: [5, 150, 105], textColor: 255, fontSize: 7.5 },
      bodyStyles: { fontSize: 7.2, textColor: BRAND_DARK },
    });
    y = nextY(y + 38);

    // Budget Optimizer selected portfolio details
    if (selectedBudget && selectedBudget.attributedItems.length > 0) {
      y = addSectionHeading(
        doc,
        '8. Selected Budget Investment Portfolio',
        'Incremental attributed savings prevent double-counting overlapping interventions.',
        y,
        margin,
        pageWidth,
      );

      autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [['ID', 'Intervention', 'Category', 'Cost (INR)', 'Incremental CO2e (kg)', 'Waste (kg)']],
        body: selectedBudget.attributedItems.map((item) => [
          item.intervention.id,
          item.intervention.name,
          item.intervention.category,
          formatPdfInr(item.intervention.implementationCostInr),
          formatPdfNum(item.incrementalCarbonSavingsKgCo2e, 1),
          formatPdfNum(item.incrementalWasteDivertedKg, 1),
        ]),
        theme: 'grid',
        headStyles: { fillColor: BRAND_PRIMARY, textColor: 255, fontSize: 7.5 },
        bodyStyles: { fontSize: 7.1, textColor: BRAND_DARK },
      });
      y = nextY(y + 35);
    }

    // Tracked actions (if any)
    if (payload.trackedActions.length > 0) {
      y = addSectionHeading(
        doc,
        '9. Implementation Progress Tracker',
        'User-managed roadmap actions stored locally in the browser.',
        y,
        margin,
        pageWidth,
      );

      autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [['Action', 'Status', 'Department', 'Stage', 'Target Date']],
        body: payload.trackedActions.map((a) => [
          a.title,
          a.status,
          a.department,
          a.stage,
          a.targetCompletionDate ?? 'Unscheduled',
        ]),
        theme: 'striped',
        headStyles: { fillColor: BRAND_PRIMARY, textColor: 255, fontSize: 7.4 },
        bodyStyles: { fontSize: 7, textColor: BRAND_DARK },
      });
    }

    // Emission factor registry page
    doc.addPage();
    y = 20;
    y = addSectionHeading(
      doc,
      '10. Active Emission Factor Registry',
      'Preserves original dataset references alongside NOT_ASSIGNED status and any user overrides.',
      y,
      margin,
      pageWidth,
    );

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['ID', 'Category', 'Applicable Item', 'Value', 'Unit', 'Status', 'Source']],
      body: payload.registry.all.map((f) => [
        f.factorId,
        f.category,
        f.applicableItem,
        f.factorValue !== null ? String(f.factorValue) : 'NOT_ASSIGNED',
        f.factorUnit,
        f.classification,
        f.sourceName || 'Not provided',
      ]),
      theme: 'striped',
      headStyles: { fillColor: BRAND_PRIMARY, textColor: 255, fontSize: 7.2 },
      bodyStyles: { fontSize: 6.7, textColor: BRAND_DARK },
      columnStyles: { 2: { cellWidth: 42 }, 6: { cellWidth: 34 } },
    });
    y = nextY(y + 40);

    y = addSectionHeading(
      doc,
      '11. Methodology Boundaries & Limitations',
      'Transparent scope disclosure for competition judging.',
      y,
      margin,
      pageWidth,
    );
    const notes = [
      '• Synthetic dataset: All 2027 campus activity records are illustrative synthetic data, not measured ANITS campus utilities.',
      '• Electricity boundary: EF001 is reported in kg CO2 per kWh and treated as its CO2e contribution in combined estimates.',
      '• Transportation boundary: Motorized factors (EF002–EF005) are lifecycle g CO2e/p-km; walking/cycling (EF006–EF007) are 0 operational kg CO2e/p-km.',
      '• Waste boundary: EF010–EF014 remain NOT_ASSIGNED and are never converted to zero. Organic treatment (EF008/EF009) requires explicit pathway assumptions.',
      '• Enrolled population: Validated as unique mode sum per complete date (2,000 students), never summed across 365 days.',
      '• Financial assumptions: Electricity tariff and intervention implementation costs are editable illustrative planning assumptions, not quotes.',
    ];
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(...BRAND_DARK);
    for (const line of notes) {
      const wrapped = doc.splitTextToSize(line, contentWidth);
      if (y + wrapped.length * 3.6 > pageHeight - 16) {
        doc.addPage();
        y = 20;
      }
      doc.text(wrapped, margin, y);
      y += wrapped.length * 3.6 + 1.4;
    }
  }

  // Page numbers & consistent footer across all pages
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setDrawColor(...BORDER_SUBTLE);
    doc.setLineWidth(0.2);
    doc.line(margin, pageHeight - 11, pageWidth - margin, pageHeight - 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...TEXT_MUTED);
    doc.text(
      `EcoPulse | ${PROJECT_META.team} (${PROJECT_META.teamId}) | ${PROJECT_META.event} — Synthetic Demonstration Data`,
      margin,
      pageHeight - 6.8,
    );
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - margin, pageHeight - 6.8, {
      align: 'right',
    });
  }

  const buffer = doc.output('arraybuffer');
  if (saveFile) {
    doc.save(fileName);
  }

  return {
    fileName,
    pageCount,
    byteLength: buffer.byteLength,
  };
}
