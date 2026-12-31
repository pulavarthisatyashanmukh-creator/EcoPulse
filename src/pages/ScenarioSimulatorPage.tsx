import { useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Info,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  Badge,
  BaselineVsScenarioChart,
  ChartContainer,
  EcoScoreCard,
  ErrorState,
  LoadingState,
  ScenarioComparisonPanel,
} from '@/components';
import { SCENARIO_PRESETS } from '@/calculations';
import { useCampusAnalytics } from '@/hooks';
import { useEcoPulseStore } from '@/store';
import type {
  CommuteShiftSource,
  CommuteShiftTarget,
  SavedScenario,
  ScenarioPresetId,
} from '@/types';
import { cn, formatCurrencyINR, formatNumber, formatPercent } from '@/utils';

const PRESET_ORDER: Array<Exclude<ScenarioPresetId, 'custom'>> = [
  'baseline',
  'conservative',
  'balanced',
  'aggressive',
];

export function ScenarioSimulatorPage() {
  const [scenarioName, setScenarioName] = useState('');
  const { loadPhase, loadError, snapshot, scenario, comparisonRows, filterOptions } =
    useCampusAnalytics();

  const ensureDataLoaded = useEcoPulseStore((s) => s.ensureDataLoaded);
  const activePresetId = useEcoPulseStore((s) => s.activePresetId);
  const scenarioInputs = useEcoPulseStore((s) => s.scenarioInputs);
  const updateScenarioInput = useEcoPulseStore((s) => s.updateScenarioInput);
  const applyScenarioPreset = useEcoPulseStore((s) => s.applyScenarioPreset);
  const resetScenarioInputs = useEcoPulseStore((s) => s.resetScenarioInputs);
  const savedScenarios = useEcoPulseStore((s) => s.savedScenarios);
  const saveScenario = useEcoPulseStore((s) => s.saveScenario);
  const deleteSavedScenario = useEcoPulseStore((s) => s.deleteSavedScenario);
  const loadSavedScenario = useEcoPulseStore((s) => s.loadSavedScenario);
  const tariff = useEcoPulseStore((s) => s.electricityTariffInrPerKwh);
  const setTariff = useEcoPulseStore((s) => s.setElectricityTariffInrPerKwh);

  if (loadPhase === 'idle' || loadPhase === 'loading') {
    return (
      <section className="surface-card rounded-xl p-6">
        <LoadingState title="Preparing Dynamic Scenario Simulator…" />
      </section>
    );
  }

  if (loadPhase === 'error' || !snapshot || !scenario) {
    return (
      <section className="surface-card rounded-xl p-6">
        <ErrorState
          title="Scenario Simulator unavailable"
          description={loadError ?? 'Could not load 2027 datasets.'}
          onAction={() => void ensureDataLoaded(true)}
        />
      </section>
    );
  }

  const toggleTargetBuilding = (buildingId: string) => {
    const current = scenarioInputs.electricityTargetBuildingIds;
    const next = current.includes(buildingId)
      ? current.filter((id) => id !== buildingId)
      : [...current, buildingId];
    updateScenarioInput('electricityTargetBuildingIds', next);
  };

  const handleSave = () => {
    const trimmed = scenarioName.trim();
    const label =
      trimmed ||
      `Scenario #${savedScenarios.length + 1} (${activePresetId})`;
    const entry: Omit<SavedScenario, 'datasetVersion' | 'assumptionsHash' | 'isStale'> = {
      id: `sc-${Date.now()}-${savedScenarios.length + 1}`,
      name: label,
      createdAt: new Date().toLocaleTimeString(),
      presetId: activePresetId,
      inputs: {
        ...scenarioInputs,
        electricityTargetBuildingIds: [...scenarioInputs.electricityTargetBuildingIds],
        customTargetMix: { ...scenarioInputs.customTargetMix },
        organicDiversion: { ...scenarioInputs.organicDiversion },
      },
      electricityTariffInrPerKwh: tariff,
      summary: {
        baselineEmissionsKgCo2e: scenario.baselineCombinedEmissionsKgCo2e,
        projectedEmissionsKgCo2e: scenario.projectedCombinedEmissionsKgCo2e,
        avoidedEmissionsKgCo2e: scenario.totalEmissionsAvoidedKgCo2e,
        reductionPct: scenario.overallReductionPct,
        electricitySavedKwh: scenario.electricitySavedKwh,
        financialSavingsInr: scenario.estimatedElectricityBillSavingsInr,
        projectedRecyclingRatePct: scenario.projectedRecyclingRatePct,
        projectedEcoScore: scenario.projectedEcoScore.score,
      },
    };
    saveScenario(entry);
    setScenarioName('');
  };

  return (
    <div className="space-y-6">
      {/* Presets & Reset Bar */}
      <section className="surface-card rounded-xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-eco-primary dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
              <SlidersHorizontal className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-[15px] font-bold text-[var(--text-primary)]">
                  Scenario Presets ({snapshot.periodLabel})
                </h2>
                <Badge variant={activePresetId === 'custom' ? 'amber' : 'emerald'}>
                  {activePresetId === 'custom'
                    ? 'Custom Scenario'
                    : SCENARIO_PRESETS[activePresetId].label}
                </Badge>
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                Baseline data stays strictly immutable; every change recalculates live in memory.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={resetScenarioInputs}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {PRESET_ORDER.map((presetId) => {
            const preset = SCENARIO_PRESETS[presetId];
            const active = activePresetId === presetId;
            return (
              <button
                key={presetId}
                type="button"
                onClick={() => applyScenarioPreset(presetId)}
                className={cn(
                  'rounded-xl border px-3.5 py-2.5 text-left transition-colors',
                  active
                    ? 'border-eco-primary bg-emerald-50 dark:border-eco-accent dark:bg-emerald-950/50'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/40 hover:border-[var(--border-strong)]',
                )}
              >
                <div className="text-xs font-bold text-[var(--text-primary)]">
                  {preset.label}
                </div>
                <p className="mt-0.5 text-[10.5px] leading-snug text-[var(--text-muted)]">
                  {preset.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* 10 Live Output Metrics */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {[
          {
            label: 'Baseline Footprint',
            value: scenario.baselineCombinedEmissionsKgCo2e !== null
              ? `${formatNumber(scenario.baselineCombinedEmissionsKgCo2e, 1)} kg`
              : 'Unavailable',
            sub: 'Quantified excl. waste',
          },
          {
            label: 'Projected Footprint',
            value: scenario.projectedCombinedEmissionsKgCo2e !== null
              ? `${formatNumber(scenario.projectedCombinedEmissionsKgCo2e, 1)} kg`
              : 'Unavailable',
            sub: 'CO2e equivalent est.',
          },
          {
            label: 'Avoided Emissions',
            value: scenario.totalEmissionsAvoidedKgCo2e !== null
              ? `${formatNumber(scenario.totalEmissionsAvoidedKgCo2e, 1)} kg`
              : 'Unavailable',
            sub: scenario.overallReductionPct !== null
              ? `${formatPercent(scenario.overallReductionPct, 2)} reduction`
              : '—',
            accent: 'text-domain-recycling',
          },
          {
            label: 'Electricity Saved',
            value: `${formatNumber(scenario.electricitySavedKwh, 0)} kWh`,
            sub: `₹${tariff}/kWh tariff`,
            accent: 'text-domain-electricity',
          },
          {
            label: 'Financial Savings',
            value: formatCurrencyINR(scenario.estimatedElectricityBillSavingsInr),
            sub: 'Illustrative INR',
            accent: 'text-domain-electricity',
          },
          {
            label: 'New Recycling Rate',
            value: formatPercent(scenario.projectedRecyclingRatePct, 2),
            sub: `From ${formatPercent(scenario.baselineRecyclingRatePct, 2)}`,
            accent: 'text-domain-recycling',
          },
          {
            label: 'Waste Diverted',
            value: `+${formatNumber(scenario.additionalDivertedWasteKg, 1)} kg`,
            sub: 'Mass only (no CO2e)',
          },
          {
            label: 'New Per-Student',
            value: scenario.projectedPerStudentKgCo2e !== null
              ? `${formatNumber(scenario.projectedPerStudentKgCo2e, 2)} kg`
              : 'Unavailable',
            sub: `Was ${scenario.baselinePerStudentKgCo2e !== null ? formatNumber(scenario.baselinePerStudentKgCo2e, 2) : '—'} kg`,
            accent: 'text-domain-transport',
          },
          {
            label: 'Updated EcoScore',
            value: scenario.projectedEcoScore.score !== null
              ? `${formatNumber(scenario.projectedEcoScore.score, 1)} / 100`
              : '—',
            sub: `Internal (${scenario.projectedEcoScore.rating})`,
          },
          {
            label: 'Reduction %',
            value: scenario.overallReductionPct !== null
              ? formatPercent(scenario.overallReductionPct, 2)
              : '—',
            sub: 'Quantified total',
            accent: 'text-eco-primary dark:text-eco-accent',
          },
        ].map((metric) => (
          <div key={metric.label} className="surface-card rounded-xl p-3.5">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {metric.label}
            </p>
            <p
              className={cn(
                'mt-1 font-display text-[15px] font-bold tabular-nums',
                metric.accent ?? 'text-[var(--text-primary)]',
              )}
            >
              {metric.value}
            </p>
            <p className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">{metric.sub}</p>
          </div>
        ))}
      </section>

      {/* Three Mandatory Sliders */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {/* SLIDER 1: Electricity Reduction (0–50%) */}
        <div className="surface-card flex flex-col rounded-xl p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <Badge variant="amber">Slider 1 · EF001</Badge>
              <label
                htmlFor="slider-electricity"
                className="mt-2 block font-display text-sm font-bold text-[var(--text-primary)]"
              >
                Electricity Reduction
              </label>
            </div>
            <span className="font-display text-xl font-bold text-domain-electricity tabular-nums">
              -{scenarioInputs.electricityReductionPct}%
            </span>
          </div>

          <input
            id="slider-electricity"
            type="range"
            min={0}
            max={50}
            step={1}
            value={scenarioInputs.electricityReductionPct}
            onChange={(e) =>
              updateScenarioInput('electricityReductionPct', Number(e.target.value))
            }
            className="eco-slider mt-4 w-full"
          />
          <div className="mt-1.5 flex justify-between text-[10.5px] text-[var(--text-muted)] tabular-nums">
            <span>0%</span>
            <span>25%</span>
            <span>50%</span>
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                Target Buildings
              </span>
              <button
                type="button"
                onClick={() => updateScenarioInput('electricityTargetBuildingIds', [])}
                className="text-[10.5px] font-medium text-eco-primary hover:underline dark:text-eco-accent"
              >
                All ({filterOptions.buildings.length})
              </button>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {filterOptions.buildings.map((b) => {
                const selected =
                  scenarioInputs.electricityTargetBuildingIds.length === 0 ||
                  scenarioInputs.electricityTargetBuildingIds.includes(b.id);
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => toggleTargetBuilding(b.id)}
                    aria-pressed={selected}
                    className={cn(
                      'rounded-md border px-2 py-1 text-[10.5px] font-medium transition-colors',
                      selected
                        ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-muted)]',
                    )}
                    title={b.name}
                  >
                    {b.id}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
            <label htmlFor="sim-tariff" className="text-[var(--text-muted)]">
              Tariff (₹/kWh, illustrative):
            </label>
            <input
              id="sim-tariff"
              type="number"
              min={0}
              max={50}
              step={0.5}
              value={tariff}
              onChange={(e) => setTariff(Number(e.target.value))}
              className="h-7 w-20 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-right text-xs font-semibold tabular-nums"
            />
          </div>
        </div>

        {/* SLIDER 2: Recycling Rate Increase (percentage points) */}
        <div className="surface-card flex flex-col rounded-xl p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <Badge variant="emerald">Slider 2 · Mass Only</Badge>
              <label
                htmlFor="slider-recycling"
                className="mt-2 block font-display text-sm font-bold text-[var(--text-primary)]"
              >
                Recycling Rate Increase
              </label>
            </div>
            <span className="font-display text-xl font-bold text-domain-recycling tabular-nums">
              +{scenarioInputs.recyclingIncreasePct} pp
            </span>
          </div>

          <input
            id="slider-recycling"
            type="range"
            min={0}
            max={60}
            step={1}
            value={scenarioInputs.recyclingIncreasePct}
            onChange={(e) =>
              updateScenarioInput('recyclingIncreasePct', Number(e.target.value))
            }
            className="eco-slider mt-4 w-full"
          />
          <div className="mt-1.5 flex justify-between text-[10.5px] text-[var(--text-muted)] tabular-nums">
            <span>+0 pp</span>
            <span>+30 pp</span>
            <span>+60 pp</span>
          </div>

          <div className="mt-4 space-y-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/50 p-3 text-[11.5px] tabular-nums">
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Total waste (constant):</span>
              <strong className="text-[var(--text-primary)]">{formatNumber(scenario.baselineTotalWasteKg, 2)} kg</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">New recycling rate:</span>
              <strong className="text-domain-recycling">
                {formatPercent(scenario.projectedRecyclingRatePct, 2)}
                {scenario.recyclingRateCappedAt100 && ' (capped)'}
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Additional diverted:</span>
              <strong className="text-[var(--text-primary)]">+{formatNumber(scenario.additionalDivertedWasteKg, 2)} kg</strong>
            </div>
          </div>

          <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-domain-recycling" aria-hidden="true" />
            <span>{scenario.wasteEmissionsNote}</span>
          </p>
        </div>

        {/* SLIDER 3: Green Commuting Shift (0–60%) */}
        <div className="surface-card flex flex-col rounded-xl p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <Badge variant="blue">Slider 3 · EF002–EF007</Badge>
              <label
                htmlFor="slider-commute"
                className="mt-2 block font-display text-sm font-bold text-[var(--text-primary)]"
              >
                Green Commuting Shift
              </label>
            </div>
            <span className="font-display text-xl font-bold text-domain-transport tabular-nums">
              {scenarioInputs.greenCommutingShiftPct}%
            </span>
          </div>

          <input
            id="slider-commute"
            type="range"
            min={0}
            max={60}
            step={1}
            value={scenarioInputs.greenCommutingShiftPct}
            onChange={(e) =>
              updateScenarioInput('greenCommutingShiftPct', Number(e.target.value))
            }
            className="eco-slider mt-4 w-full"
          />
          <div className="mt-1.5 flex justify-between text-[10.5px] text-[var(--text-muted)] tabular-nums">
            <span>0%</span>
            <span>30%</span>
            <span>60%</span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="shift-source" className="block text-[10.5px] font-semibold text-[var(--text-muted)]">
                Shift From
              </label>
              <select
                id="shift-source"
                value={scenarioInputs.commuteShiftSource}
                onChange={(e) =>
                  updateScenarioInput('commuteShiftSource', e.target.value as CommuteShiftSource)
                }
                className="mt-1 h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11.5px]"
              >
                <option value="both">Car + Two-wheeler</option>
                <option value="M04">Car only (M04)</option>
                <option value="M03">Two-wheeler only (M03)</option>
              </select>
            </div>
            <div>
              <label htmlFor="shift-target" className="block text-[10.5px] font-semibold text-[var(--text-muted)]">
                Shift To
              </label>
              <select
                id="shift-target"
                value={scenarioInputs.commuteShiftTarget}
                onChange={(e) =>
                  updateScenarioInput('commuteShiftTarget', e.target.value as CommuteShiftTarget)
                }
                className="mt-1 h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11.5px]"
              >
                <option value="M05">Bicycle (M05 · EF006)</option>
                <option value="M06">Walking (M06 · EF007)</option>
                <option value="M01">College Bus (M01 · EF002)</option>
                <option value="M02">Public Bus (M02 · EF003)</option>
                <option value="custom">Custom Mixed Target</option>
              </select>
            </div>
          </div>

          {scenarioInputs.commuteShiftTarget === 'custom' && (
            <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/50 p-2.5 text-[11px]">
              {(
                [
                  ['collegeBusPct', 'College Bus'],
                  ['publicBusPct', 'Public Bus'],
                  ['bicyclePct', 'Bicycle'],
                  ['walkingPct', 'Walking'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center justify-between gap-1">
                  <span className="text-[var(--text-muted)]">{label}</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={scenarioInputs.customTargetMix[key]}
                    onChange={(e) =>
                      updateScenarioInput('customTargetMix', {
                        ...scenarioInputs.customTargetMix,
                        [key]: Math.max(0, Number(e.target.value)),
                      })
                    }
                    className="h-6 w-12 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1 text-right tabular-nums"
                  />
                </label>
              ))}
            </div>
          )}

          <p className="mt-3 text-[10.5px] leading-relaxed text-[var(--text-muted)]">
            {scenario.transportBoundaryDisclosure}
          </p>
        </div>
      </section>

      {/* Optional Organic Waste Treatment Diversion (Separately Modeled) */}
      <section className="surface-card rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-[15px] font-bold text-[var(--text-primary)]">
              Optional: Organic Waste Landfill → Composting Diversion (EF008 / EF009)
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Available organic waste: <strong>{formatNumber(scenario.organicDiversion.availableOrganicKg, 2)} kg</strong>.
              Modeled <strong>separately</strong> from the quantified footprint until baseline treatment splits are confirmed.
            </p>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={scenarioInputs.organicDiversion.enabled}
              onChange={(e) =>
                updateScenarioInput('organicDiversion', {
                  ...scenarioInputs.organicDiversion,
                  enabled: e.target.checked,
                })
              }
              className="h-4 w-4 accent-eco-primary"
            />
            Enable separate organic model
          </label>
        </div>

        {scenarioInputs.organicDiversion.enabled && (
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label htmlFor="organic-diversion-kg" className="block text-[11px] font-medium text-[var(--text-muted)]">
                Diverted from landfill to composting (kg)
              </label>
              <input
                id="organic-diversion-kg"
                type="number"
                min={0}
                max={scenario.organicDiversion.availableOrganicKg}
                step={10}
                value={scenarioInputs.organicDiversion.divertedFromLandfillToCompostKg}
                onChange={(e) =>
                  updateScenarioInput('organicDiversion', {
                    ...scenarioInputs.organicDiversion,
                    divertedFromLandfillToCompostKg: Number(e.target.value),
                  })
                }
                className="mt-1 h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs tabular-nums"
              />
            </div>

            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/50 p-3 text-xs tabular-nums">
              <div className="text-[var(--text-muted)]">Landfill (EF009) → Compost (EF008)</div>
              <div className="mt-1 font-semibold text-[var(--text-primary)]">
                {scenario.organicDiversion.landfillBaselineKgCo2e !== null
                  ? `${formatNumber(scenario.organicDiversion.landfillBaselineKgCo2e, 2)} → ${formatNumber(scenario.organicDiversion.compostProjectedKgCo2e ?? 0, 2)} kg CO2e`
                  : 'Invalid input'}
              </div>
            </div>

            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs tabular-nums dark:border-emerald-800 dark:bg-emerald-950/50">
              <div className="text-eco-primary dark:text-emerald-300">Separately Modeled Savings</div>
              <div className="mt-1 font-display text-base font-bold text-eco-primary dark:text-emerald-200">
                {scenario.organicDiversion.separatelyModeledSavingsKgCo2e !== null
                  ? `${formatNumber(scenario.organicDiversion.separatelyModeledSavingsKgCo2e, 2)} kg CO2e`
                  : '—'}
              </div>
            </div>
          </div>
        )}

        {scenario.organicDiversion.warning && (
          <p className="mt-3 flex items-center gap-1.5 text-xs text-rose-700 dark:text-rose-300">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {scenario.organicDiversion.warning}
          </p>
        )}
      </section>

      {/* Visual Comparison + Updated EcoScore */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <ChartContainer
          title="Baseline vs. Projected Quantified Emissions"
          subtitle="Live comparison across Electricity, Transportation, and Combined Quantified totals."
          badgeText="Animated"
          className="lg:col-span-8"
          heightClassName="h-[300px]"
        >
          <BaselineVsScenarioChart scenario={scenario} />
        </ChartContainer>

        <EcoScoreCard result={scenario.projectedEcoScore} className="lg:col-span-4" />
      </div>

      {/* Save & Compare Scenarios */}
      <section className="surface-card rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-[15px] font-bold text-[var(--text-primary)]">
              Save & Compare Scenarios
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Snapshot configurations side by side for hackathon evaluation.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              placeholder="Scenario name (optional)"
              aria-label="Scenario name"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs"
            />
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-eco-primary px-3.5 text-xs font-semibold text-white transition-colors hover:bg-eco-primary-hover"
            >
              <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
              Save Scenario
            </button>
          </div>
        </div>

        {savedScenarios.length === 0 ? (
          <p className="mt-4 rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface-subtle)]/40 px-4 py-6 text-center text-xs text-[var(--text-muted)]">
            No saved scenarios yet. Adjust the sliders or select a preset and click <strong>Save Scenario</strong> to compare side by side.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-2.5 pr-3">Name</th>
                  <th className="px-3 py-2.5">Projected (kg)</th>
                  <th className="px-3 py-2.5">Avoided (kg)</th>
                  <th className="px-3 py-2.5">Reduction %</th>
                  <th className="px-3 py-2.5">Bill Savings</th>
                  <th className="px-3 py-2.5">Recycling</th>
                  <th className="px-3 py-2.5">EcoScore</th>
                  <th className="py-2.5 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {savedScenarios.map((sc) => (
                  <tr key={sc.id}>
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                        <span>{sc.name}</span>
                        {sc.isStale && <Badge variant="amber">Stale</Badge>}
                      </div>
                      <div className="text-[10.5px] text-[var(--text-muted)]">{sc.createdAt}</div>
                    </td>
                    <td className="px-3 py-2.5 tabular-nums">
                      {sc.summary.projectedEmissionsKgCo2e !== null
                        ? formatNumber(sc.summary.projectedEmissionsKgCo2e, 1)
                        : '—'}
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-domain-recycling tabular-nums">
                      {sc.summary.avoidedEmissionsKgCo2e !== null
                        ? formatNumber(sc.summary.avoidedEmissionsKgCo2e, 1)
                        : '—'}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums">
                      {sc.summary.reductionPct !== null
                        ? formatPercent(sc.summary.reductionPct, 2)
                        : '—'}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums">
                      {formatCurrencyINR(sc.summary.financialSavingsInr)}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums">
                      {formatPercent(sc.summary.projectedRecyclingRatePct, 2)}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums">
                      {sc.summary.projectedEcoScore !== null
                        ? formatNumber(sc.summary.projectedEcoScore, 1)
                        : '—'}
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => loadSavedScenario(sc.id)}
                          aria-label={`Load scenario ${sc.name}`}
                          className="inline-flex h-7 items-center gap-1 rounded border border-[var(--border-subtle)] px-2 text-[11px] hover:bg-[var(--bg-surface-subtle)]"
                        >
                          <Upload className="h-3 w-3" aria-hidden="true" />
                          Load
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSavedScenario(sc.id)}
                          aria-label={`Delete scenario ${sc.name}`}
                          className="inline-flex h-7 items-center justify-center rounded border border-rose-200 px-2 text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/50"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ScenarioComparisonPanel
        rows={comparisonRows}
        scenarioInputs={scenarioInputs}
      />
    </div>
  );
}
