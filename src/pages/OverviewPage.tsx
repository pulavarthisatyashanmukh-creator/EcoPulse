import { FileDown, Info, RotateCcw, SlidersHorizontal, Target, Wallet } from 'lucide-react';
import {
  Badge,
  BaselineVsScenarioChart,
  ChartContainer,
  DatasetStatusStrip,
  EcoScoreCard,
  EmptyState,
  EnvironmentalCoveragePanel,
  EnvironmentalInsightsPanel,
  ErrorState,
  FootprintDonutChart,
  HotspotTablePanel,
  KpiCard,
  LoadingState,
  MonthlyElectricityBarChart,
  MonthlyTrendsChart,
  ScenarioComparisonPanel,
  SimpleDataTable,
  TabularChartShell,
  TransportModeEmissionsChart,
  WasteStackedBarChart,
} from '@/components';
import { MONTH_OPTIONS } from '@/data';
import { useCampusAnalytics } from '@/hooks';
import { useEcoPulseStore } from '@/store';
import type { DayTypeFilter } from '@/types';
import { formatNumber, formatPercent } from '@/utils';

export function OverviewPage() {
  const {
    loadPhase,
    loadError,
    snapshot,
    scenario,
    hotspots,
    kpiCards,
    comparisonRows,
    insights,
  } = useCampusAnalytics();

  const bundle = useEcoPulseStore((s) => s.bundle);
  const ensureDataLoaded = useEcoPulseStore((s) => s.ensureDataLoaded);
  const filters = useEcoPulseStore((s) => s.filters);
  const updateFilter = useEcoPulseStore((s) => s.updateFilter);
  const resetFilters = useEcoPulseStore((s) => s.resetFilters);
  const scenarioInputs = useEcoPulseStore((s) => s.scenarioInputs);
  const setActiveModule = useEcoPulseStore((s) => s.setActiveModule);
  const setExportModalOpen = useEcoPulseStore((s) => s.setExportModalOpen);

  if (loadPhase === 'idle' || loadPhase === 'loading') {
    return (
      <section className="surface-card rounded-xl p-6">
        <LoadingState
          title="Loading 2027 campus datasets…"
          description="Parsing and validating electricity, transportation, waste, and emission factor CSV files once in the browser."
        />
      </section>
    );
  }

  if (loadPhase === 'error') {
    return (
      <section className="surface-card rounded-xl p-6">
        <ErrorState
          title="Could not load canonical 2027 CSV datasets"
          description={loadError ?? 'Unknown loading error.'}
          actionLabel="Retry loading"
          onAction={() => void ensureDataLoaded(true)}
        />
      </section>
    );
  }

  if (!bundle || !snapshot || !scenario) {
    return (
      <section className="surface-card rounded-xl p-6">
        <EmptyState
          title="No dataset records available"
          description="Verify the four 2027 CSV files exist inside datasets/ and run npm run sync:data."
          actionLabel="Reload datasets"
          onAction={() => void ensureDataLoaded(true)}
        />
      </section>
    );
  }

  const hasFilters =
    filters.month !== null || filters.quarter !== null || filters.dayType !== 'all';

  return (
    <div className="space-y-6">
      <DatasetStatusStrip
        report={bundle.qualityReport}
        onInspectData={() => setActiveModule('campus-data')}
      />

      {/* Reporting Period Filter Bar & Coverage Disclosure */}
      <section className="surface-card flex flex-col gap-3 rounded-xl px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-2.5 lg:items-center">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-emerald-200 bg-emerald-50 text-eco-primary dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
            <Info className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <div className="text-xs leading-relaxed text-[var(--text-secondary)]">
            <strong className="font-semibold text-[var(--text-primary)]">
              {snapshot.periodLabel}:
            </strong>{' '}
            {snapshot.coverageDisclosure}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter month"
            value={filters.month ?? ''}
            onChange={(e) =>
              updateFilter('month', e.target.value ? Number(e.target.value) : null)
            }
            className="h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)]"
          >
            <option value="">All Months (2027)</option>
            {MONTH_OPTIONS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter quarter"
            value={filters.quarter ?? ''}
            onChange={(e) =>
              updateFilter(
                'quarter',
                e.target.value ? (Number(e.target.value) as 1 | 2 | 3 | 4) : null,
              )
            }
            className="h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)]"
          >
            <option value="">All Quarters</option>
            <option value="1">Q1 (Jan–Mar)</option>
            <option value="2">Q2 (Apr–Jun)</option>
            <option value="3">Q3 (Jul–Sep)</option>
            <option value="4">Q4 (Oct–Dec)</option>
          </select>

          <select
            aria-label="Filter day type"
            value={filters.dayType}
            onChange={(e) => updateFilter('dayType', e.target.value as DayTypeFilter)}
            className="h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)]"
          >
            <option value="all">All Days</option>
            <option value="weekday">Weekdays Only</option>
            <option value="weekend">Weekends Only</option>
          </select>

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)]"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset
            </button>
          )}
        </div>
      </section>

      {/* Six Executive KPI Cards */}
      <section aria-labelledby="kpi-grid-heading">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2
            id="kpi-grid-heading"
            className="font-display text-sm font-bold text-[var(--text-primary)]"
          >
            Executive Sustainability KPIs ({snapshot.periodLabel})
          </h2>
          <Badge variant={snapshot.isPartialPeriod ? 'amber' : 'emerald'}>
            {snapshot.isPartialPeriod
              ? 'Selected Period Total (Not Annualized)'
              : 'Full Year 2027'}
          </Badge>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {kpiCards.map((item) => (
            <KpiCard key={item.id} item={item} />
          ))}
        </div>
      </section>

      {/* Executive Quick Actions Row */}
      <section
        aria-label="Quick planning actions"
        className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3"
      >
        <div className="text-xs">
          <span className="font-semibold text-[var(--text-primary)]">Quick Actions:</span>{' '}
          <span className="text-[var(--text-muted)]">
            Jump directly from live measurements to simulation, optimization, or reporting.
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveModule('scenario-simulator')}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-subtle)]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-eco-primary dark:text-eco-accent" aria-hidden="true" />
            Simulate Changes
          </button>
          <button
            type="button"
            onClick={() => setActiveModule('carbon-target-planner')}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-subtle)]"
          >
            <Target className="h-3.5 w-3.5 text-eco-primary dark:text-eco-accent" aria-hidden="true" />
            Set Carbon Target
          </button>
          <button
            type="button"
            onClick={() => setActiveModule('budget-optimizer')}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-subtle)]"
          >
            <Wallet className="h-3.5 w-3.5 text-eco-primary dark:text-eco-accent" aria-hidden="true" />
            Optimize Budget
          </button>
          <button
            type="button"
            onClick={() => setExportModalOpen(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-eco-primary px-3 text-xs font-semibold text-white transition-colors hover:bg-eco-primary-hover"
          >
            <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
            Generate Report
          </button>
        </div>
      </section>

      {/* Overview Charts Row 1: Donut + Monthly Emissions Trend */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <ChartContainer
          title="Carbon Footprint Distribution"
          subtitle="Quantified sources only (waste CO2e excluded unless explicitly modelled)."
          badgeText="Live 2027"
          className="lg:col-span-4"
          heightClassName="h-[300px]"
        >
          <TabularChartShell
            label="Carbon footprint distribution"
            chart={<FootprintDonutChart snapshot={snapshot} />}
            table={
              <SimpleDataTable
                caption="Carbon footprint distribution by source"
                headers={['Source', 'tCO2e est.']}
                rows={[
                  [
                    'Electricity (CO2 as CO2e)',
                    formatNumber((snapshot.electricityEmissionsKgCo2 ?? 0) / 1000, 2),
                  ],
                  [
                    'Transportation (CO2e)',
                    formatNumber((snapshot.transportationEmissionsKgCo2e ?? 0) / 1000, 2),
                  ],
                  [
                    'Waste CO2e',
                    snapshot.wasteIncluded
                      ? formatNumber((snapshot.organicWasteEmissionsKgCo2e ?? 0) / 1000, 2)
                      : 'Not quantified',
                  ],
                ]}
              />
            }
          />
        </ChartContainer>

        <ChartContainer
          title="Monthly Quantified Emissions & Recycling"
          subtitle="Electricity (tCO2), Transportation (tCO2e), and weighted recycling rate (%)."
          badgeText="Live 2027"
          className="lg:col-span-8"
          heightClassName="h-[300px]"
        >
          <TabularChartShell
            label="Monthly quantified emissions trend"
            chart={
              <MonthlyTrendsChart
                electricityMonthly={snapshot.electricity.monthly}
                transportationMonthly={snapshot.transportation.monthly}
                wasteMonthly={snapshot.waste.monthly}
              />
            }
            table={
              <SimpleDataTable
                caption="Monthly emissions and recycling rate"
                headers={['Month', 'Elec (tCO2)', 'Trans (tCO2e)', 'Recycling %']}
                rows={snapshot.electricity.monthly.map((m) => {
                  const t = snapshot.transportation.monthly.find(
                    (tm) => tm.monthNumber === m.monthNumber,
                  );
                  const w = snapshot.waste.monthly.find(
                    (wm) => wm.monthNumber === m.monthNumber,
                  );
                  return [
                    m.monthName,
                    formatNumber((m.emissionsKgCo2 ?? 0) / 1000, 2),
                    formatNumber((t?.totalEmissionsKgCo2e ?? 0) / 1000, 2),
                    w ? formatPercent(w.recyclingRatePct, 1) : '—',
                  ];
                })}
              />
            }
          />
        </ChartContainer>
      </div>

      {/* Overview Charts Row 2: Monthly Electricity + Waste Stacked */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartContainer
          title="Monthly Electricity Consumption"
          subtitle="Total grid electricity demand (kWh) per month."
          badgeText="Electricity"
          heightClassName="h-[275px]"
        >
          <TabularChartShell
            label="Monthly electricity consumption"
            chart={<MonthlyElectricityBarChart data={snapshot.electricity.monthly} />}
            table={
              <SimpleDataTable
                caption="Monthly electricity consumption"
                headers={['Month', 'kWh', 'kg CO2']}
                rows={snapshot.electricity.monthly.map((m) => [
                  m.monthName,
                  formatNumber(m.consumptionKwh, 0),
                  formatNumber(m.emissionsKgCo2 ?? 0, 1),
                ])}
              />
            }
          />
        </ChartContainer>

        <ChartContainer
          title="Recycled vs. Unrecycled Waste"
          subtitle="Monthly mass breakdown (kg) — CO2e not quantified by default."
          badgeText="Mass Only"
          heightClassName="h-[275px]"
        >
          <TabularChartShell
            label="Recycled vs unrecycled waste"
            chart={<WasteStackedBarChart data={snapshot.waste.monthly} />}
            table={
              <SimpleDataTable
                caption="Monthly recycled vs unrecycled waste"
                headers={['Month', 'Recycled (kg)', 'Unrecycled (kg)', 'Rate']}
                rows={snapshot.waste.monthly.map((m) => [
                  m.monthName,
                  formatNumber(m.recycledWasteKg, 1),
                  formatNumber(m.unrecycledWasteKg, 1),
                  formatPercent(m.recyclingRatePct, 1),
                ])}
              />
            }
          />
        </ChartContainer>
      </div>

      {/* Overview Charts Row 3: Transport Modes + Baseline vs Scenario */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartContainer
          title="Transportation Mode Emissions"
          subtitle="Six-mode lifecycle CO2e estimates normalized from g/p-km to tCO2e."
          badgeText="Mobility"
          heightClassName="h-[280px]"
        >
          <TabularChartShell
            label="Transportation mode emissions"
            chart={<TransportModeEmissionsChart modes={snapshot.transportation.byMode} />}
            table={
              <SimpleDataTable
                caption="Transportation mode emissions"
                headers={['Mode', 'p-km', 'tCO2e', 'Share']}
                rows={snapshot.transportation.byMode.map((m) => [
                  m.transportMode,
                  formatNumber(m.totalPassengerKm, 0),
                  formatNumber((m.totalEmissionsKgCo2e ?? 0) / 1000, 2),
                  m.shareOfEmissionsPct !== null ? formatPercent(m.shareOfEmissionsPct, 1) : '—',
                ])}
              />
            }
          />
        </ChartContainer>

        <ChartContainer
          title="Baseline vs. Proposed Scenario"
          subtitle="Compares quantified emissions against active Scenario Simulator levers."
          badgeText="Scenario"
          heightClassName="h-[280px]"
        >
          <TabularChartShell
            label="Baseline vs proposed scenario"
            chart={<BaselineVsScenarioChart scenario={scenario} />}
            table={
              <SimpleDataTable
                caption="Baseline vs proposed scenario emissions"
                headers={['Source', 'Baseline (tCO2e)', 'Proposed (tCO2e)']}
                rows={[
                  [
                    'Electricity',
                    formatNumber((scenario.baselineElectricityEmissionsKgCo2 ?? 0) / 1000, 2),
                    formatNumber((scenario.projectedElectricityEmissionsKgCo2 ?? 0) / 1000, 2),
                  ],
                  [
                    'Transportation',
                    formatNumber((scenario.baselineTransportEmissionsKgCo2e ?? 0) / 1000, 2),
                    formatNumber((scenario.projectedTransportEmissionsKgCo2e ?? 0) / 1000, 2),
                  ],
                  [
                    'Combined Quantified',
                    formatNumber((scenario.baselineCombinedEmissionsKgCo2e ?? 0) / 1000, 2),
                    formatNumber((scenario.projectedCombinedEmissionsKgCo2e ?? 0) / 1000, 2),
                  ],
                ]}
              />
            }
          />
        </ChartContainer>
      </div>

      {/* EcoScore + Scenario Comparison Table + Insights */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <EcoScoreCard result={snapshot.ecoScore} className="xl:col-span-4" />
        <ScenarioComparisonPanel
          rows={comparisonRows}
          scenarioInputs={scenarioInputs}
          onOpenSimulator={() => setActiveModule('scenario-simulator')}
          className="xl:col-span-8"
        />
      </div>

      <EnvironmentalInsightsPanel insights={insights} />

      <EnvironmentalCoveragePanel
        snapshot={snapshot}
        onOpenMethodology={() => setActiveModule('assumptions-reports')}
      />

      {/* Compact Smart Insights Strip (Phase 8 Integration) */}
      <section className="surface-card rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
              Smart Insights & Action Readiness
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Rule-based recommendations derived from live hotspots, data quality, and optimization models.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveModule('smart-recommendations')}
            className="text-xs font-semibold text-eco-primary hover:underline dark:text-eco-accent"
          >
            View All Recommendations →
          </button>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
          {hotspots.slice(0, 3).map((h) => (
            <div key={h.id} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/40 p-3 text-xs">
              <Badge variant={h.domain === 'electricity' ? 'amber' : h.domain === 'transportation' ? 'blue' : 'emerald'}>
                {h.domain}
              </Badge>
              <p className="mt-1.5 font-semibold text-[var(--text-primary)]">{h.title}</p>
              <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{h.recommendedInvestigation}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Top Ranked Hotspots Preview */}
      <HotspotTablePanel
        hotspots={hotspots.slice(0, 4)}
        onNavigateDomain={() => setActiveModule('environmental-analytics')}
      />
    </div>
  );
}
