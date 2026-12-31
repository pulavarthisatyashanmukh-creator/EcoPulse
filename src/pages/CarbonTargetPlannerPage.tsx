import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookmarkPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Lock,
  RotateCcw,
  Target,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  Badge,
  ChartContainer,
  ErrorState,
  FeasibleStrategyCanvasMap,
  LoadingState,
  ReductionContributionChart,
  SimpleDataTable,
  StrategyComparisonChart,
  TabularChartShell,
  TargetFeasibilityGauge,
} from '@/components';
import { useCampusAnalytics } from '@/hooks';
import {
  runTargetOptimization,
  type EvaluatedCandidate,
  type ImplementationPriority,
  type RankedStrategy,
} from '@/optimization';
import { useEcoPulseStore } from '@/store';
import type { CommuteShiftSource, CommuteShiftTarget } from '@/types';
import { cn, formatCurrencyINR, formatNumber, formatPercent } from '@/utils';

const QUICK_TARGETS = [10, 20, 30, 40, 50] as const;

export function CarbonTargetPlannerPage() {
  const [showHowItWorks, setShowHowItWorks] = useState(false);
  const [showConstraints, setShowConstraints] = useState(true);
  const [showMathDetails, setShowMathDetails] = useState(false);
  const [inspectedCandidate, setInspectedCandidate] = useState<EvaluatedCandidate | null>(null);
  const [planName, setPlanName] = useState('');
  const [confirmOverwriteStrategy, setConfirmOverwriteStrategy] = useState<RankedStrategy | null>(null);

  const { loadPhase, loadError, registry, snapshot, filterOptions } = useCampusAnalytics();
  const ensureDataLoaded = useEcoPulseStore((s) => s.ensureDataLoaded);
  const datasetVersion = useEcoPulseStore((s) => s.datasetVersion);
  const tariff = useEcoPulseStore((s) => s.electricityTariffInrPerKwh);
  const targetPct = useEcoPulseStore((s) => s.targetReductionPct);
  const setTargetPct = useEcoPulseStore((s) => s.setTargetReductionPct);
  const constraints = useEcoPulseStore((s) => s.planningConstraints);
  const updateConstraints = useEcoPulseStore((s) => s.updatePlanningConstraints);
  const resetConstraints = useEcoPulseStore((s) => s.resetPlanningConstraints);
  const scenarioInputs = useEcoPulseStore((s) => s.scenarioInputs);
  const applyStrategyToSimulator = useEcoPulseStore((s) => s.applyStrategyToSimulator);
  const savedPlans = useEcoPulseStore((s) => s.savedOptimizationPlans);
  const savePlan = useEcoPulseStore((s) => s.saveOptimizationPlan);
  const deletePlan = useEcoPulseStore((s) => s.deleteOptimizationPlan);

  const optimization = useMemo(() => {
    if (!snapshot || !registry) return null;
    return runTargetOptimization(
      snapshot,
      registry,
      targetPct,
      constraints,
      tariff,
      datasetVersion,
    );
  }, [snapshot, registry, targetPct, constraints, tariff, datasetVersion]);

  if (loadPhase === 'idle' || loadPhase === 'loading') {
    return (
      <section className="surface-card rounded-xl p-6">
        <LoadingState title="Preparing Reverse Carbon Target Planner…" />
      </section>
    );
  }

  if (loadPhase === 'error' || !snapshot || !optimization) {
    return (
      <section className="surface-card rounded-xl p-6">
        <ErrorState
          title="Carbon Target Planner unavailable"
          description={loadError ?? 'Could not load 2027 campus datasets.'}
          onAction={() => void ensureDataLoaded(true)}
        />
      </section>
    );
  }

  const baseline = optimization.baselineFootprintKgCo2e ?? 0;
  const hasUnsavedSimulatorEdits =
    scenarioInputs.electricityReductionPct > 0 ||
    scenarioInputs.greenCommutingShiftPct > 0 ||
    scenarioInputs.recyclingIncreasePct > 0;

  const statusTone =
    optimization.status === 'ACHIEVABLE' || optimization.status === 'TARGET_ALREADY_ACHIEVED'
      ? 'emerald'
      : optimization.status === 'NEAR_LIMITS'
        ? 'amber'
        : 'danger';

  const handleApplyClick = (strategy: RankedStrategy) => {
    if (hasUnsavedSimulatorEdits) {
      setConfirmOverwriteStrategy(strategy);
    } else {
      applyStrategyToSimulator(strategy.toScenarioInputs());
    }
  };

  const handleSavePlan = (strategy: RankedStrategy) => {
    savePlan({
      id: `plan-${Date.now()}-${savedPlans.length + 1}`,
      name: planName.trim() || `${targetPct}% Target · ${strategy.name}`,
      createdAt: new Date().toLocaleTimeString(),
      reportingPeriod: optimization.reportingPeriod,
      targetReductionPct: targetPct,
      strategyName: strategy.name,
      strategyId: strategy.id,
      constraints: {
        ...constraints,
        eligibleBuildingIds: [...constraints.eligibleBuildingIds],
        excludedBuildingIds: [...constraints.excludedBuildingIds],
        customTargetMix: { ...constraints.customTargetMix },
      },
      achievedReductionPct: strategy.candidate.achievedReductionPct,
      projectedFootprintKgCo2e: strategy.candidate.projectedFootprintKgCo2e,
      avoidedEmissionsKgCo2e: strategy.candidate.avoidedEmissionsKgCo2e,
    });
    setPlanName('');
  };

  const toggleBuildingExclusion = (buildingId: string) => {
    const excluded = constraints.excludedBuildingIds;
    const next = excluded.includes(buildingId)
      ? excluded.filter((id) => id !== buildingId)
      : [...excluded, buildingId];
    updateConstraints({ excludedBuildingIds: next });
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="surface-card flex flex-wrap items-start justify-between gap-3 rounded-xl p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-eco-primary dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
            <Target className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                Carbon Target Planner
              </h2>
              <Badge variant={optimization.isPartialPeriod ? 'amber' : 'emerald'}>
                {optimization.reportingPeriod}
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Set your environmental goal and discover feasible strategies to achieve it. Unlike the Scenario Simulator (forward “what-if”), this planner works backward using deterministic constrained grid-search optimization.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowHowItWorks((v) => !v)}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3 text-xs font-medium hover:bg-[var(--bg-surface-subtle)]"
        >
          <HelpCircle className="h-3.5 w-3.5 text-eco-accent" aria-hidden="true" />
          How does this work?
        </button>
      </section>

      {showHowItWorks && (
        <section className="surface-card rounded-xl border-emerald-200 bg-emerald-50/40 p-4 text-xs leading-relaxed text-[var(--text-secondary)] dark:border-emerald-800 dark:bg-emerald-950/30">
          <strong className="text-[var(--text-primary)]">Deterministic Constrained Grid Search:</strong>{' '}
          EcoPulse evaluates permitted integer combinations of electricity reduction (0–50%) and private vehicle commuting shifts (0–60%) using precomputed dataset aggregates and your active emission factors. It minimizes a convex quadratic effort score to propose Balanced, Energy-First, and Mobility-First plans — zero randomness, zero LLM guessing, and every selected plan is cross-verified against the Phase 4 Scenario Simulator engine.
        </section>
      )}

      {/* Four Top Summary Cards */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="surface-card rounded-xl p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Current Quantified Footprint
          </p>
          <p className="mt-1.5 font-display text-xl font-bold text-[var(--text-primary)] tabular-nums">
            {optimization.baselineFootprintKgCo2e !== null
              ? `${formatNumber(optimization.baselineFootprintKgCo2e / 1000, 2)} tCO2e`
              : 'Unavailable'}
          </p>
          <p className="mt-0.5 text-[10.5px] text-[var(--text-muted)] tabular-nums">
            {optimization.baselineFootprintKgCo2e !== null
              ? `${formatNumber(optimization.baselineFootprintKgCo2e, 2)} kg est.`
              : 'Missing factor'}
          </p>
        </div>

        <div className="surface-card rounded-xl p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Target Footprint
          </p>
          <p className="mt-1.5 font-display text-xl font-bold text-eco-primary tabular-nums dark:text-eco-accent">
            {optimization.targetFootprintKgCo2e !== null
              ? `${formatNumber(optimization.targetFootprintKgCo2e / 1000, 2)} tCO2e`
              : 'Unavailable'}
          </p>
          <p className="mt-0.5 text-[10.5px] text-[var(--text-muted)] tabular-nums">
            −{formatPercent(targetPct, 1)} goal
          </p>
        </div>

        <div className="surface-card rounded-xl p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Required Carbon Savings
          </p>
          <p className="mt-1.5 font-display text-xl font-bold text-domain-electricity tabular-nums">
            {optimization.requiredSavingsKgCo2e !== null
              ? `${formatNumber(optimization.requiredSavingsKgCo2e / 1000, 2)} tCO2e`
              : 'Unavailable'}
          </p>
          <p className="mt-0.5 text-[10.5px] text-[var(--text-muted)] tabular-nums">
            {optimization.requiredSavingsKgCo2e !== null
              ? `${formatNumber(optimization.requiredSavingsKgCo2e, 1)} kg`
              : '—'}
          </p>
        </div>

        <div className="surface-card rounded-xl p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Max Achievable Reduction
          </p>
          <p className="mt-1.5 font-display text-xl font-bold text-domain-transport tabular-nums">
            {optimization.maxAchievableReductionPct !== null
              ? formatPercent(optimization.maxAchievableReductionPct, 2)
              : 'Unavailable'}
          </p>
          <p className="mt-0.5 text-[10.5px] text-[var(--text-muted)] tabular-nums">
            {optimization.maxAchievableSavingsKgCo2e !== null
              ? `${formatNumber(optimization.maxAchievableSavingsKgCo2e / 1000, 2)} tCO2e max`
              : '—'}
          </p>
        </div>
      </section>

      {/* Main Two-Column Layout */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT PANEL: Target Input + Constraints */}
        <div className="space-y-4 lg:col-span-5">
          <section className="surface-card rounded-xl p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                Reduction Target
              </h3>
              <button
                type="button"
                onClick={() => setTargetPct(30)}
                className="text-[11px] font-medium text-eco-primary hover:underline dark:text-eco-accent"
              >
                Reset (30%)
              </button>
            </div>

            <div className="mt-4 flex items-center gap-3">
              <input
                type="range"
                aria-label="Carbon reduction target percentage slider"
                min={0}
                max={100}
                step={1}
                value={targetPct}
                onChange={(e) => setTargetPct(Number(e.target.value))}
                className="eco-slider flex-1"
              />
              <input
                type="number"
                aria-label="Carbon reduction target percentage input"
                min={0}
                max={100}
                step={1}
                value={targetPct}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val)) setTargetPct(val);
                }}
                className="h-9 w-16 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-center text-sm font-bold tabular-nums"
              />
              <span className="text-sm font-semibold text-[var(--text-muted)]">%</span>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {QUICK_TARGETS.map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setTargetPct(pct)}
                  className={cn(
                    'rounded-md border px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-colors',
                    targetPct === pct
                      ? 'border-eco-primary bg-eco-primary text-white dark:border-eco-accent dark:bg-eco-accent dark:text-slate-950'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)]',
                  )}
                >
                  {pct}%
                </button>
              ))}
            </div>

            {baseline > 0 && (
              <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
                <label htmlFor="target-abs-kg" className="text-[var(--text-muted)]">
                  Or target in kg CO2e avoided:
                </label>
                <input
                  id="target-abs-kg"
                  type="number"
                  min={0}
                  max={Math.round(baseline)}
                  step={1000}
                  value={Math.round((baseline * targetPct) / 100)}
                  onChange={(e) => {
                    const kg = Number(e.target.value);
                    if (Number.isFinite(kg) && kg >= 0 && baseline > 0) {
                      setTargetPct(Math.round(Math.min(100, (kg / baseline) * 100)));
                    }
                  }}
                  className="h-8 w-28 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-right text-xs font-semibold tabular-nums"
                />
              </div>
            )}
          </section>

          {/* Planning Constraints */}
          <section className="surface-card rounded-xl p-5">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowConstraints((v) => !v)}
                className="flex items-center gap-1.5 font-display text-sm font-bold text-[var(--text-primary)]"
              >
                Planning Constraints
                {showConstraints ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={resetConstraints}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Reset all
              </button>
            </div>

            {showConstraints && (
              <div className="mt-4 space-y-5 text-xs">
                {/* Constraint A: Electricity */}
                <div className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/40 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text-primary)]">
                      A. Electricity Reduction (max {constraints.maxElectricityReductionPct}%)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateConstraints({ electricityLocked: !constraints.electricityLocked })
                      }
                      aria-label={constraints.electricityLocked ? 'Unlock electricity reduction' : 'Lock electricity reduction'}
                      className={cn(
                        'inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10.5px] font-medium',
                        constraints.electricityLocked
                          ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]',
                      )}
                    >
                      {constraints.electricityLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                      {constraints.electricityLocked ? 'Locked' : 'Lock'}
                    </button>
                  </div>

                  {constraints.electricityLocked ? (
                    <label className="flex items-center justify-between gap-2">
                      <span className="text-[var(--text-muted)]">Locked value (%)</span>
                      <input
                        type="number"
                        min={0}
                        max={constraints.maxElectricityReductionPct}
                        value={constraints.lockedElectricityReductionPct}
                        onChange={(e) =>
                          updateConstraints({ lockedElectricityReductionPct: Number(e.target.value) })
                        }
                        className="h-7 w-16 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-right tabular-nums"
                      />
                    </label>
                  ) : (
                    <input
                      type="range"
                      aria-label="Maximum electricity reduction allowed"
                      min={0}
                      max={50}
                      step={1}
                      value={constraints.maxElectricityReductionPct}
                      onChange={(e) =>
                        updateConstraints({ maxElectricityReductionPct: Number(e.target.value) })
                      }
                      className="eco-slider w-full"
                    />
                  )}

                  <div className="pt-1">
                    <div className="text-[10.5px] text-[var(--text-muted)]">
                      Click a building ID to exclude it from electricity interventions:
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {filterOptions.buildings.map((b) => {
                        const excluded = constraints.excludedBuildingIds.includes(b.id);
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => toggleBuildingExclusion(b.id)}
                            aria-pressed={!excluded}
                            title={`${b.name} (${excluded ? 'Excluded' : 'Included'})`}
                            className={cn(
                              'rounded border px-2 py-0.5 text-[10.5px] font-medium',
                              excluded
                                ? 'border-rose-200 bg-rose-50 text-rose-700 line-through dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300',
                            )}
                          >
                            {b.id}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Constraint B: Transportation */}
                <div className="space-y-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/40 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text-primary)]">
                      B. Green Commuting Shift (max {constraints.maxTransportShiftPct}%)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateConstraints({ transportLocked: !constraints.transportLocked })
                      }
                      aria-label={constraints.transportLocked ? 'Unlock transport shift' : 'Lock transport shift'}
                      className={cn(
                        'inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10.5px] font-medium',
                        constraints.transportLocked
                          ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]',
                      )}
                    >
                      {constraints.transportLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                      {constraints.transportLocked ? 'Locked' : 'Lock'}
                    </button>
                  </div>

                  {constraints.transportLocked ? (
                    <label className="flex items-center justify-between gap-2">
                      <span className="text-[var(--text-muted)]">Locked shift (%)</span>
                      <input
                        type="number"
                        min={0}
                        max={constraints.maxTransportShiftPct}
                        value={constraints.lockedTransportShiftPct}
                        onChange={(e) =>
                          updateConstraints({ lockedTransportShiftPct: Number(e.target.value) })
                        }
                        className="h-7 w-16 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-right tabular-nums"
                      />
                    </label>
                  ) : (
                    <input
                      type="range"
                      aria-label="Maximum commuting shift allowed"
                      min={0}
                      max={60}
                      step={1}
                      value={constraints.maxTransportShiftPct}
                      onChange={(e) =>
                        updateConstraints({ maxTransportShiftPct: Number(e.target.value) })
                      }
                      className="eco-slider w-full"
                    />
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <select
                      aria-label="Commuting source mode"
                      value={constraints.commuteShiftSource}
                      onChange={(e) =>
                        updateConstraints({ commuteShiftSource: e.target.value as CommuteShiftSource })
                      }
                      className="h-8 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11px]"
                    >
                      <option value="both">From: Car + Two-wheeler</option>
                      <option value="M04">From: Car (M04)</option>
                      <option value="M03">From: Two-wheeler (M03)</option>
                    </select>
                    <select
                      aria-label="Commuting destination mode"
                      value={constraints.commuteShiftTarget}
                      onChange={(e) =>
                        updateConstraints({ commuteShiftTarget: e.target.value as CommuteShiftTarget })
                      }
                      className="h-8 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11px]"
                    >
                      <option value="M01">To: College Bus (M01)</option>
                      <option value="M02">To: Public Bus (M02)</option>
                      <option value="M05">To: Bicycle (M05)</option>
                      <option value="M06">To: Walking (M06)</option>
                      <option value="custom">To: Custom Mixed</option>
                    </select>
                  </div>
                </div>

                {/* Constraint C: Separate Recycling Objective */}
                <div className="space-y-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/40 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[var(--text-primary)]">
                      C. Recycling Target (Separate Mass Goal)
                    </span>
                    <span className="font-semibold text-domain-recycling tabular-nums">
                      {formatPercent(
                        constraints.desiredRecyclingRatePct ?? snapshot.waste.overallRecyclingRatePct,
                        1,
                      )}
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Desired recycling rate percentage"
                    min={Math.ceil(snapshot.waste.overallRecyclingRatePct)}
                    max={100}
                    step={1}
                    value={Math.round(
                      constraints.desiredRecyclingRatePct ?? snapshot.waste.overallRecyclingRatePct,
                    )}
                    onChange={(e) =>
                      updateConstraints({ desiredRecyclingRatePct: Number(e.target.value) })
                    }
                    className="eco-slider w-full"
                  />
                  <p className="text-[10.5px] text-[var(--text-muted)]">
                    Never counted toward CO2e savings because EF010–EF014 are NOT_ASSIGNED.
                  </p>
                </div>

                {/* Constraint D: Implementation Priority */}
                <div className="space-y-1.5">
                  <label className="block font-semibold text-[var(--text-primary)]">
                    D. Implementation Priority
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['balanced', 'Balanced'],
                        ['electricity', 'Energy-First'],
                        ['mobility', 'Mobility-First'],
                      ] as Array<[ImplementationPriority, string]>
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => updateConstraints({ priority: id })}
                        className={cn(
                          'rounded-md border px-2 py-1.5 text-[11px] font-semibold transition-colors',
                          constraints.priority === id
                            ? 'border-eco-primary bg-eco-primary text-white dark:border-eco-accent dark:bg-eco-accent dark:text-slate-950'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)]',
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* RIGHT PANEL: Feasibility Status + Gauge + Binding/Relaxation */}
        <div className="space-y-4 lg:col-span-7">
          <section className="surface-card rounded-xl p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                {statusTone === 'emerald' ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-domain-recycling" aria-hidden="true" />
                ) : (
                  <AlertTriangle
                    className={cn(
                      'mt-0.5 h-5 w-5 shrink-0',
                      statusTone === 'amber' ? 'text-domain-electricity' : 'text-rose-600',
                    )}
                    aria-hidden="true"
                  />
                )}
                <div>
                  <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                    {optimization.statusHeadline}
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    {optimization.statusDetail}
                  </p>
                </div>
              </div>
              <Badge variant={statusTone}>{optimization.status.replace(/_/g, ' ')}</Badge>
            </div>

            <div className="mt-5">
              <TargetFeasibilityGauge result={optimization} />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-[11.5px] text-[var(--text-muted)] tabular-nums">
              <span>
                Evaluated: <strong>{optimization.evaluatedCandidatesCount}</strong> combinations
              </span>
              <span>
                Feasible: <strong>{optimization.feasibleCandidatesCount}</strong> combinations
              </span>
              {optimization.remainingGapKgCo2e > 0 && (
                <span className="font-semibold text-rose-600 dark:text-rose-300">
                  Gap: {formatNumber(optimization.remainingGapKgCo2e, 1)} kg CO2e
                </span>
              )}
            </div>
          </section>

          {/* Recommended Primary Strategy OR Infeasible Guidance */}
          {optimization.primaryStrategy ? (
            <section className="surface-card rounded-xl p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <Badge variant="emerald">Recommended · Lowest Modeled Effort</Badge>
                  <h3 className="mt-1.5 font-display text-base font-bold text-[var(--text-primary)]">
                    {optimization.primaryStrategy.name}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    {optimization.primaryStrategy.explanation}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    placeholder="Plan name…"
                    aria-label="Optimization plan name"
                    value={planName}
                    onChange={(e) => setPlanName(e.target.value)}
                    className="h-8 w-36 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => handleSavePlan(optimization.primaryStrategy!)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-strong)] px-2.5 text-xs font-medium hover:bg-[var(--bg-surface-subtle)]"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyClick(optimization.primaryStrategy!)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-eco-primary px-3.5 text-xs font-semibold text-white hover:bg-eco-primary-hover"
                  >
                    Apply Strategy
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/50 p-3">
                  <div className="text-[10.5px] text-[var(--text-muted)]">Electricity Cut</div>
                  <div className="mt-0.5 font-display text-lg font-bold text-domain-electricity tabular-nums">
                    -{optimization.primaryStrategy.candidate.electricityReductionPct}%
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/50 p-3">
                  <div className="text-[10.5px] text-[var(--text-muted)]">Commute Shift</div>
                  <div className="mt-0.5 font-display text-lg font-bold text-domain-transport tabular-nums">
                    {optimization.primaryStrategy.candidate.transportShiftPct}%
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/50 p-3">
                  <div className="text-[10.5px] text-[var(--text-muted)]">Avoided CO2e</div>
                  <div className="mt-0.5 font-display text-base font-bold text-domain-recycling tabular-nums">
                    {formatNumber(optimization.primaryStrategy.candidate.avoidedEmissionsKgCo2e / 1000, 2)} t
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/50 p-3">
                  <div className="text-[10.5px] text-[var(--text-muted)]">Bill Savings (est.)</div>
                  <div className="mt-0.5 font-display text-base font-bold text-[var(--text-primary)] tabular-nums">
                    {formatCurrencyINR(optimization.primaryStrategy.candidate.estimatedBillSavingsInr)}
                  </div>
                </div>
              </div>

              {optimization.duplicateStrategyNote && (
                <p className="mt-3 text-[11.5px] text-[var(--text-muted)]">
                  {optimization.duplicateStrategyNote}
                </p>
              )}
            </section>
          ) : (
            <section className="surface-card space-y-3 rounded-xl border-rose-200 p-5 dark:border-rose-900">
              <h3 className="font-display text-sm font-bold text-rose-800 dark:text-rose-200">
                Closest Achievable Result & Binding Constraints
              </h3>
              {optimization.closestInfeasibleCandidate && (
                <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                  Maximum permitted combination: <strong>{optimization.closestInfeasibleCandidate.electricityReductionPct}% electricity</strong> +{' '}
                  <strong>{optimization.closestInfeasibleCandidate.transportShiftPct}% commute shift</strong> achieves{' '}
                  <strong>{formatPercent(optimization.closestInfeasibleCandidate.achievedReductionPct, 2)}</strong> ({formatNumber(optimization.closestInfeasibleCandidate.avoidedEmissionsKgCo2e, 1)} kg CO2e saved).
                </p>
              )}
              {optimization.bindingConstraints.length > 0 && (
                <ul className="list-disc space-y-1 pl-5 text-xs text-[var(--text-secondary)]">
                  {optimization.bindingConstraints.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* Constraint Relaxation Options */}
          {optimization.relaxationOptions.length > 0 && (
            <section className="surface-card rounded-xl p-5">
              <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                Suggested Constraint Adjustments
              </h3>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {optimization.relaxationOptions.map((opt) => (
                  <div key={opt.id} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/40 p-3 text-xs">
                    <div className="font-semibold text-[var(--text-primary)]">{opt.label}</div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{opt.detail}</p>
                    <p className="mt-1 font-semibold text-domain-recycling tabular-nums">
                      +{formatNumber(opt.additionalSavingsKgCo2e / 1000, 2)} tCO2e extra potential (new max {formatPercent(opt.newMaxReductionPct, 2)})
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Overwrite Confirmation Modal */}
      {confirmOverwriteStrategy && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="surface-card w-full max-w-md rounded-xl p-5 shadow-2xl">
            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
              Overwrite active Simulator inputs?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              Your Scenario Simulator currently has non-zero edits. Applying <strong>{confirmOverwriteStrategy.name}</strong> will replace those slider values (original baseline data remains untouched).
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOverwriteStrategy(null)}
                className="rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const s = confirmOverwriteStrategy;
                  setConfirmOverwriteStrategy(null);
                  applyStrategyToSimulator(s.toScenarioInputs());
                }}
                className="rounded-lg bg-eco-primary px-3.5 py-1.5 text-xs font-semibold text-white"
              >
                Apply & Open Simulator
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Strategy Comparison Cards */}
      {optimization.strategies.length > 0 && (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {optimization.strategies.map((st) => (
            <article key={st.id} className="surface-card flex flex-col justify-between rounded-xl p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">{st.name}</h3>
                  <Badge variant={st.verifiedAgainstScenarioEngine ? 'emerald' : 'danger'}>
                    {st.verifiedAgainstScenarioEngine ? 'Verified' : 'Mismatch'}
                  </Badge>
                </div>
                <p className="mt-1 text-[11.5px] text-[var(--text-muted)]">{st.explanation}</p>

                <dl className="mt-3 space-y-1 text-xs tabular-nums">
                  <div className="flex justify-between"><dt className="text-[var(--text-muted)]">Electricity Cut</dt><dd className="font-semibold text-domain-electricity">-{st.candidate.electricityReductionPct}%</dd></div>
                  <div className="flex justify-between"><dt className="text-[var(--text-muted)]">Commute Shift</dt><dd className="font-semibold text-domain-transport">{st.candidate.transportShiftPct}%</dd></div>
                  <div className="flex justify-between"><dt className="text-[var(--text-muted)]">Avoided CO2e</dt><dd className="font-semibold text-domain-recycling">{formatNumber(st.candidate.avoidedEmissionsKgCo2e, 1)} kg</dd></div>
                  <div className="flex justify-between"><dt className="text-[var(--text-muted)]">Neutral Balanced Effort</dt><dd className="font-medium">{st.neutralBalancedEffortScore.toFixed(1)}</dd></div>
                  <div className="flex justify-between"><dt className="text-[var(--text-muted)]">Bill Savings (est.)</dt><dd className="font-medium">{formatCurrencyINR(st.candidate.estimatedBillSavingsInr)}</dd></div>
                </dl>
              </div>

              <button
                type="button"
                onClick={() => handleApplyClick(st)}
                className="mt-4 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] text-xs font-semibold hover:bg-[var(--bg-surface-subtle)]"
              >
                Apply {st.name}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </article>
          ))}
        </section>
      )}

      {/* Visualizations Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {optimization.primaryStrategy && (
          <ChartContainer
            title="Reduction Contribution Breakdown"
            subtitle="Quantified kg CO2e savings contributed by electricity and transportation."
            badgeText="Recommended"
            heightClassName="h-[270px]"
          >
            <ReductionContributionChart strategy={optimization.primaryStrategy} />
          </ChartContainer>
        )}

        <ChartContainer
          title="Strategy Comparison vs. Target"
          subtitle="Baseline vs. recommended feasible strategies (with target reference line)."
          badgeText="tCO2e"
          heightClassName="h-[270px]"
        >
          <StrategyComparisonChart result={optimization} />
        </ChartContainer>
      </div>

      {/* 2D Feasible Strategy Canvas Map */}
      <ChartContainer
        title="Interactive 2D Feasible Strategy Map"
        subtitle="Hover or click any combination to inspect modeled results (up to 3,111 combinations rendered smoothly on canvas)."
        badgeText={`${optimization.evaluatedCandidatesCount} points`}
        heightClassName="h-auto"
      >
        <TabularChartShell
          label="2D feasible strategy map"
          chart={
            <div className="space-y-2">
              <FeasibleStrategyCanvasMap
                candidates={optimization.candidates}
                selectedCandidate={optimization.primaryStrategy?.candidate ?? null}
                onSelectCandidate={setInspectedCandidate}
              />
              {inspectedCandidate && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-xs text-[var(--text-primary)] tabular-nums dark:border-emerald-800 dark:bg-emerald-950/40">
                  Selected point: <strong>−{inspectedCandidate.electricityReductionPct}% electricity</strong> +{' '}
                  <strong>{inspectedCandidate.transportShiftPct}% commute shift</strong> →{' '}
                  <strong>{formatPercent(inspectedCandidate.achievedReductionPct, 2)}</strong> reduction ({formatNumber(inspectedCandidate.avoidedEmissionsKgCo2e, 1)} kg avoided · {inspectedCandidate.feasible ? 'Feasible' : 'Short of target'})
                </div>
              )}
            </div>
          }
          table={
            <SimpleDataTable
              caption="Sample of evaluated feasible candidates"
              headers={['Elec %', 'Commute %', 'Avoided (kg)', 'Reduction %', 'Balanced Effort']}
              rows={optimization.candidates
                .filter((c) => c.feasible)
                .sort((a, b) => a.neutralBalancedEffortScore - b.neutralBalancedEffortScore)
                .slice(0, 20)
                .map((c) => [
                  `-${c.electricityReductionPct}%`,
                  `${c.transportShiftPct}%`,
                  formatNumber(c.avoidedEmissionsKgCo2e, 1),
                  formatPercent(c.achievedReductionPct, 2),
                  c.neutralBalancedEffortScore.toFixed(1),
                ])}
            />
          }
        />
      </ChartContainer>

      {/* Expandable Mathematical Explanation */}
      <section className="surface-card rounded-xl p-5">
        <button
          type="button"
          onClick={() => setShowMathDetails((v) => !v)}
          className="flex w-full items-center justify-between text-left"
        >
          <span className="font-display text-sm font-bold text-[var(--text-primary)]">
            How was this plan calculated?
          </span>
          {showMathDetails ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>

        {showMathDetails && (
          <div className="mt-4 space-y-2 text-xs leading-relaxed text-[var(--text-secondary)]">
            <p>{optimization.explanation.methodSummary}</p>
            <p className="text-[var(--text-muted)]">{optimization.explanation.deterministicDisclaimer}</p>
            <div className="grid grid-cols-1 gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/50 p-3 sm:grid-cols-2">
              <div>Electricity range: <strong>{optimization.explanation.electricityRange}</strong></div>
              <div>Transport range: <strong>{optimization.explanation.transportRange}</strong></div>
              <div>Eligible buildings: <strong>{optimization.explanation.eligibleBuildingsLabel}</strong></div>
              <div>Transport modes: <strong>{optimization.explanation.transportModesLabel}</strong></div>
              <div>Evaluated combinations: <strong>{optimization.explanation.evaluatedCombinations}</strong></div>
              <div>Feasible combinations: <strong>{optimization.explanation.feasibleCombinations}</strong></div>
            </div>
            <ul className="list-disc pl-5 text-[11px] text-[var(--text-muted)]">
              {optimization.explanation.boundaries.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Saved Target Plans */}
      {savedPlans.length > 0 && (
        <section className="surface-card rounded-xl p-5">
          <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
            Saved Target Plans
          </h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[10.5px] uppercase text-[var(--text-muted)]">
                  <th className="py-2 pr-3">Name</th>
                  <th className="px-3 py-2">Target</th>
                  <th className="px-3 py-2">Achieved</th>
                  <th className="px-3 py-2">Projected (kg)</th>
                  <th className="py-2 pl-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {savedPlans.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2 pr-3 font-semibold">
                      {p.name} {p.isStale && <Badge variant="amber">Outdated</Badge>}
                    </td>
                    <td className="px-3 py-2 tabular-nums">{p.targetReductionPct}%</td>
                    <td className="px-3 py-2 tabular-nums">{formatPercent(p.achievedReductionPct, 2)}</td>
                    <td className="px-3 py-2 tabular-nums">{formatNumber(p.projectedFootprintKgCo2e, 1)}</td>
                    <td className="py-2 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => deletePlan(p.id)}
                        aria-label={`Delete plan ${p.name}`}
                        className="inline-flex h-7 items-center rounded border border-rose-200 px-2 text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
