import { useState } from 'react';
import { Bus, Flame, Recycle, RotateCcw, Zap, Info } from 'lucide-react';
import {
  Badge,
  BuildingDemandChart,
  BuildingIntensityChart,
  ChartContainer,
  CommuteMixChart,
  ElectricityCalendarHeatmap,
  ErrorState,
  HolidayVsRegularChart,
  HotspotTablePanel,
  LoadingState,
  LocationWasteChart,
  MaterialWasteChart,
  MonthlyElectricityBarChart,
  MonthlyPassengerKmChart,
  MonthlyRecyclingRateChart,
  SimpleDataTable,
  TabularChartShell,
  TransportFactorComparisonChart,
  TransportModeEmissionsChart,
  WasteCategoryHeatmap,
  WasteStackedBarChart,
  WeekdayWeekendElectricityChart,
} from '@/components';
import { MONTH_OPTIONS } from '@/data';
import { useCampusAnalytics } from '@/hooks';
import { useEcoPulseStore } from '@/store';
import type { DayTypeFilter, DomainCategory } from '@/types';
import { cn, formatCurrencyINR, formatNumber, formatPercent } from '@/utils';

type AnalyticsTab = 'electricity' | 'transportation' | 'waste' | 'hotspots';

const TABS: Array<{ id: AnalyticsTab; label: string; icon: typeof Zap }> = [
  { id: 'electricity', label: 'Electricity', icon: Zap },
  { id: 'transportation', label: 'Transportation', icon: Bus },
  { id: 'waste', label: 'Waste & Recycling', icon: Recycle },
  { id: 'hotspots', label: 'Hotspots', icon: Flame },
];

export function EnvironmentalAnalyticsPage() {
  const [activeTab, setActiveTab] = useState<AnalyticsTab>('electricity');
  const {
    loadPhase,
    loadError,
    registry,
    snapshot,
    hotspots,
    electricityDayTypeAvg,
    wasteHeatmap,
    filterOptions,
  } = useCampusAnalytics();

  const ensureDataLoaded = useEcoPulseStore((s) => s.ensureDataLoaded);
  const filters = useEcoPulseStore((s) => s.filters);
  const updateFilter = useEcoPulseStore((s) => s.updateFilter);
  const resetFilters = useEcoPulseStore((s) => s.resetFilters);
  const tariff = useEcoPulseStore((s) => s.electricityTariffInrPerKwh);
  const setActiveModule = useEcoPulseStore((s) => s.setActiveModule);

  if (loadPhase === 'idle' || loadPhase === 'loading') {
    return (
      <section className="surface-card rounded-xl p-6">
        <LoadingState title="Calculating analytics & heatmaps…" />
      </section>
    );
  }

  if (loadPhase === 'error' || !snapshot || !registry) {
    return (
      <section className="surface-card rounded-xl p-6">
        <ErrorState
          title="Analytics unavailable"
          description={loadError ?? 'Could not load 2027 datasets.'}
          onAction={() => void ensureDataLoaded(true)}
        />
      </section>
    );
  }

  const handleDomainJump = (domain: DomainCategory) => {
    if (domain === 'electricity') setActiveTab('electricity');
    else if (domain === 'transportation') setActiveTab('transportation');
    else if (domain === 'recycling') setActiveTab('waste');
    else setActiveTab('hotspots');
  };

  return (
    <div className="space-y-6">
      {/* Tab navigation bar */}
      <div className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-xl p-2">
        <div role="tablist" aria-label="Analytics domains" className="flex flex-wrap gap-1">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors',
                  active
                    ? 'bg-eco-primary text-white dark:bg-eco-accent dark:text-slate-950'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)]',
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 px-2">
          <Badge variant={snapshot.isPartialPeriod ? 'amber' : 'emerald'}>
            {snapshot.periodLabel}
          </Badge>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)]"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset
          </button>
        </div>
      </div>

      {/* Contextual filter strip */}
      <section className="surface-card grid grid-cols-1 gap-3 rounded-xl p-4 sm:grid-cols-2 lg:grid-cols-5">
        <select
          aria-label="Filter month"
          value={filters.month ?? ''}
          onChange={(e) =>
            updateFilter('month', e.target.value ? Number(e.target.value) : null)
          }
          className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs"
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
          className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs"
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
          className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs"
        >
          <option value="all">All Days</option>
          <option value="weekday">Weekdays Only</option>
          <option value="weekend">Weekends Only</option>
        </select>

        {activeTab === 'electricity' && (
          <>
            <select
              aria-label="Filter building"
              value={filters.buildingId ?? ''}
              onChange={(e) => updateFilter('buildingId', e.target.value || null)}
              className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs"
            >
              <option value="">All Buildings</option>
              {filterOptions.buildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.id} · {b.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter building type"
              value={filters.buildingType ?? ''}
              onChange={(e) => updateFilter('buildingType', e.target.value || null)}
              className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs"
            >
              <option value="">All Building Types</option>
              {filterOptions.buildingTypes.map((bt) => (
                <option key={bt} value={bt}>
                  {bt}
                </option>
              ))}
            </select>
          </>
        )}

        {activeTab === 'transportation' && (
          <>
            <select
              aria-label="Filter transport mode"
              value={filters.modeId ?? ''}
              onChange={(e) => updateFilter('modeId', e.target.value || null)}
              className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs"
            >
              <option value="">All Modes</option>
              {filterOptions.modes.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id} · {m.name}
                </option>
              ))}
            </select>
            <input
              type="date"
              aria-label="Filter start date"
              min="2027-01-01"
              max="2027-12-31"
              value={filters.startDate ?? ''}
              onChange={(e) => updateFilter('startDate', e.target.value || null)}
              className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs"
            />
          </>
        )}

        {activeTab === 'waste' && (
          <>
            <select
              aria-label="Filter campus location"
              value={filters.locationId ?? ''}
              onChange={(e) => updateFilter('locationId', e.target.value || null)}
              className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs"
            >
              <option value="">All Locations</option>
              {filterOptions.locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.id} · {l.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter waste category"
              value={filters.wasteCategory ?? ''}
              onChange={(e) => updateFilter('wasteCategory', e.target.value || null)}
              className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs"
            >
              <option value="">All Categories</option>
              {filterOptions.wasteCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </>
        )}

        {activeTab === 'hotspots' && (
          <input
            type="date"
            aria-label="Filter end date"
            min="2027-01-01"
            max="2027-12-31"
            value={filters.endDate ?? ''}
            onChange={(e) => updateFilter('endDate', e.target.value || null)}
            className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs"
          />
        )}
      </section>

      {/* ELECTRICITY TAB */}
      {activeTab === 'electricity' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                label: snapshot.isPartialPeriod ? 'Selected-Period kWh' : 'Annual kWh',
                val: `${formatNumber(snapshot.electricity.totalConsumptionKwh, 2)} kWh`,
              },
              {
                label: 'Estimated Electricity Emissions',
                val: `${formatNumber(snapshot.electricity.totalEmissionsKgCo2 ?? 0, 2)} kg CO2`,
              },
              {
                label: `Estimated Bill (₹${tariff}/kWh assumed)`,
                val: formatCurrencyINR(snapshot.electricity.totalConsumptionKwh * tariff),
              },
              {
                label: 'Daily Average Consumption',
                val: snapshot.electricity.averageDailyConsumptionKwh !== null
                  ? `${formatNumber(snapshot.electricity.averageDailyConsumptionKwh, 1)} kWh/day`
                  : 'N/A',
              },
              {
                label: 'Highest Consuming Building',
                val: snapshot.electricity.highestBuilding?.buildingName ?? 'N/A',
              },
              {
                label: 'Peak Consumption Day',
                val: snapshot.electricity.peakDate
                  ? `${snapshot.electricity.peakDate.date} (${formatNumber(snapshot.electricity.peakDate.consumptionKwh, 0)} kWh)`
                  : 'N/A',
              },
            ].map((stat) => (
              <div key={stat.label} className="surface-card rounded-xl p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {stat.label}
                </p>
                <p className="mt-1.5 font-display text-lg font-bold text-[var(--text-primary)] tabular-nums">
                  {stat.val}
                </p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ChartContainer title="Eight-Building Electricity Comparison" badgeText="kWh Total" heightClassName="h-[280px]">
              <TabularChartShell
                label="Building electricity comparison"
                chart={<BuildingDemandChart buildings={snapshot.electricity.byBuilding} />}
                table={
                  <SimpleDataTable
                    caption="Building electricity totals"
                    headers={['Building', 'kWh', 'Share %', 'kWh/person-day']}
                    rows={snapshot.electricity.byBuilding.map((b) => [
                      b.buildingName,
                      formatNumber(b.consumptionKwh, 1),
                      formatPercent(b.shareOfTotalPct, 1),
                      b.kwhPerOccupiedPersonDay !== null
                        ? formatNumber(b.kwhPerOccupiedPersonDay, 2)
                        : 'N/A',
                    ])}
                  />
                }
              />
            </ChartContainer>

            <ChartContainer title="Monthly Electricity Trend" badgeText="kWh" heightClassName="h-[280px]">
              <MonthlyElectricityBarChart data={snapshot.electricity.monthly} />
            </ChartContainer>
          </div>

          <ChartContainer
            title="2027 Daily Electricity Calendar Heatmap"
            subtitle="Daily summed demand across filtered buildings (hover any day for exact kWh)."
            badgeText="Calendar"
            heightClassName="h-auto"
          >
            <ElectricityCalendarHeatmap daily={snapshot.electricity.daily} />
          </ChartContainer>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {electricityDayTypeAvg && (
              <ChartContainer title="Weekday vs. Weekend Daily Average" badgeText="kWh/day" heightClassName="h-[260px]">
                <WeekdayWeekendElectricityChart dayTypeAvg={electricityDayTypeAvg} />
              </ChartContainer>
            )}

            <ChartContainer
              title="Electricity Intensity per Occupied Person-Day"
              subtitle="Normalized using Sum(kWh) ÷ Sum(valid occupancy > 0)."
              badgeText="Normalized"
              heightClassName="h-[260px]"
            >
              <BuildingIntensityChart buildings={snapshot.electricity.byBuilding} />
            </ChartContainer>
          </div>

          <div className="surface-card flex items-start gap-2.5 rounded-xl p-4 text-xs leading-relaxed text-[var(--text-secondary)]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-domain-electricity" aria-hidden="true" />
            <span>
              <strong>Total vs. Normalized Consumption:</strong> A large residential hostel naturally consumes more total kWh than an administration block. Normalizing by occupied person-days highlights operational load intensity, though specialized laboratories and workshops still carry higher equipment baseloads unrelated to occupancy.
            </span>
          </div>
        </div>
      )}

      {/* TRANSPORTATION TAB */}
      {activeTab === 'transportation' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                label: 'Total Passenger-km',
                val: `${formatNumber(snapshot.transportation.totalPassengerKm, 0)} p-km`,
              },
              {
                label: 'Transportation Emissions',
                val: `${formatNumber(snapshot.transportation.totalEmissionsKgCo2e ?? 0, 2)} kg CO2e`,
              },
              {
                label: 'Green Commuting Share',
                val: `${formatPercent(snapshot.transportation.greenCommuteShareByCommutersPct, 1)} commuters · ${formatPercent(snapshot.transportation.greenCommuteShareByPassengerKmPct, 1)} p-km`,
              },
              {
                label: 'Active Commuting Share',
                val: `${formatPercent(snapshot.transportation.activeCommuteShareByCommutersPct, 1)} commuters`,
              },
              {
                label: 'Average Daily Commuters',
                val: snapshot.transportation.distinctDatesCount > 0
                  ? formatNumber(
                      snapshot.transportation.totalCommuterDays /
                        snapshot.transportation.distinctDatesCount,
                      0,
                    )
                  : 'N/A',
              },
              {
                label: 'Highest Emitting Mode',
                val: snapshot.transportation.highestEmittingMode?.transportMode ?? 'N/A',
              },
            ].map((stat) => (
              <div key={stat.label} className="surface-card rounded-xl p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {stat.label}
                </p>
                <p className="mt-1.5 font-display text-lg font-bold text-[var(--text-primary)] tabular-nums">
                  {stat.val}
                </p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ChartContainer title="Six-Mode Passenger-km Distribution" badgeText="Share %" heightClassName="h-[280px]">
              <CommuteMixChart modes={snapshot.transportation.byMode} />
            </ChartContainer>
            <ChartContainer title="Mode-Wise Carbon Emissions" badgeText="tCO2e" heightClassName="h-[280px]">
              <TransportModeEmissionsChart modes={snapshot.transportation.byMode} />
            </ChartContainer>
          </div>

          <ChartContainer title="Monthly Passenger Travel Trends" badgeText="p-km" heightClassName="h-[280px]">
            <MonthlyPassengerKmChart data={snapshot.transportation.monthly} />
          </ChartContainer>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ChartContainer title="Regular Day vs. Holiday Averages" badgeText="kg CO2e/day" heightClassName="h-[260px]">
              <HolidayVsRegularChart comparison={snapshot.transportation.holidayComparison} />
            </ChartContainer>
            <ChartContainer
              title="Emission Factor Comparison (per p-km)"
              subtitle="Normalized to g CO2e per passenger-km from EF002–EF007."
              badgeText="Factors"
              heightClassName="h-[260px]"
            >
              <TransportFactorComparisonChart factors={registry.all} />
            </ChartContainer>
          </div>
        </div>
      )}

      {/* WASTE TAB */}
      {activeTab === 'waste' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { label: 'Total Generated Waste', val: `${formatNumber(snapshot.waste.totalWasteKg, 2)} kg` },
              { label: 'Total Recycled Waste', val: `${formatNumber(snapshot.waste.totalRecycledKg, 2)} kg` },
              { label: 'Total Unrecycled Waste', val: `${formatNumber(snapshot.waste.totalUnrecycledKg, 2)} kg` },
              { label: 'Weighted Recycling Rate', val: formatPercent(snapshot.waste.overallRecyclingRatePct, 2) },
              { label: 'Organic Waste Quantity', val: `${formatNumber(snapshot.waste.organicWasteKg, 2)} kg` },
              {
                label: 'Waste Generated per Student',
                val: snapshot.waste.wasteGenerationPerStudentKg !== null
                  ? `${formatNumber(snapshot.waste.wasteGenerationPerStudentKg, 2)} kg / student`
                  : 'N/A',
              },
            ].map((stat) => (
              <div key={stat.label} className="surface-card rounded-xl p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {stat.label}
                </p>
                <p className="mt-1.5 font-display text-lg font-bold text-[var(--text-primary)] tabular-nums">
                  {stat.val}
                </p>
              </div>
            ))}
          </div>

          <div className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 text-xs text-[var(--text-secondary)]">
            <span>
              <strong>Treatment Data Requirement:</strong> Waste CO2e is{' '}
              <strong>not quantified by default</strong> because EF010–EF014 are{' '}
              <code>NOT_ASSIGNED</code> and composting/landfilling splits are absent from the CSV.
            </span>
            <button
              type="button"
              onClick={() => setActiveModule('assumptions-reports')}
              className="font-semibold text-eco-primary hover:underline dark:text-eco-accent"
            >
              View Assumptions & Factor Registry →
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ChartContainer title="Material-Wise Waste Distribution" badgeText="kg" heightClassName="h-[280px]">
              <MaterialWasteChart categories={snapshot.waste.byCategory} />
            </ChartContainer>
            <ChartContainer title="Location-Wise Waste Generation" badgeText="kg" heightClassName="h-[280px]">
              <LocationWasteChart locations={snapshot.waste.byLocation} />
            </ChartContainer>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ChartContainer title="Monthly Recycling Performance" badgeText="Weighted %" heightClassName="h-[270px]">
              <MonthlyRecyclingRateChart data={snapshot.waste.monthly} />
            </ChartContainer>
            <ChartContainer title="Recycled vs. Unrecycled Waste" badgeText="kg" heightClassName="h-[270px]">
              <WasteStackedBarChart data={snapshot.waste.monthly} />
            </ChartContainer>
          </div>

          {wasteHeatmap && (
            <ChartContainer
              title="Waste Category Recycling Heatmap (Location × Material)"
              subtitle="Each cell shows weighted recycling rate: Sum(recycled) ÷ Sum(total) × 100."
              badgeText="Heatmap"
              heightClassName="h-auto"
            >
              <WasteCategoryHeatmap matrix={wasteHeatmap} />
            </ChartContainer>
          )}
        </div>
      )}

      {/* HOTSPOTS TAB */}
      {activeTab === 'hotspots' && (
        <HotspotTablePanel hotspots={hotspots} onNavigateDomain={handleDomainJump} />
      )}
    </div>
  );
}
