import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  RotateCcw,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react';
import {
  Badge,
  BudgetAllocationDonutChart,
  BudgetFrontierChart,
  BudgetTargetGapChart,
  ChartContainer,
  ErrorState,
  InterventionEfficiencyChart,
  LoadingState,
} from '@/components';
import {
  DEFAULT_INTERVENTION_CATALOG,
  INTERVENTION_CATALOG_DISCLAIMER,
  type InterventionCategory,
  type InterventionDefinition,
} from '@/data/interventionAssumptions';
import { useCampusAnalytics } from '@/hooks';
import {
  runBudgetOptimization,
  type BudgetOptimizationObjective,
} from '@/optimization';
import { useEcoPulseStore } from '@/store';
import { cn, formatCurrencyINR, formatNumber, formatPercent } from '@/utils';

const QUICK_BUDGETS = [50000, 100000, 200000, 500000, 1000000] as const;

const OBJECTIVES: Array<{ id: BudgetOptimizationObjective; label: string; desc: string }> = [
  { id: 'max-carbon', label: 'Max Carbon Reduction', desc: 'Highest kg CO2e avoided within budget' },
  { id: 'max-financial', label: 'Max Financial Savings', desc: 'Highest gross electricity bill savings' },
  { id: 'min-cost-target', label: 'Min Cost for Target', desc: 'Cheapest valid plan hitting Phase 6 target' },
  { id: 'max-waste-diversion', label: 'Max Waste Diversion', desc: 'Most additional kg recycled (mass only)' },
];

export function BudgetOptimizerPage() {
  const [showExplanation, setShowExplanation] = useState(false);
  const [showCatalogEditor, setShowCatalogEditor] = useState(false);
  const [planName, setPlanName] = useState('');

  const { loadPhase, loadError, registry, snapshot } = useCampusAnalytics();
  const ensureDataLoaded = useEcoPulseStore((s) => s.ensureDataLoaded);
  const tariff = useEcoPulseStore((s) => s.electricityTariffInrPerKwh);
  const budget = useEcoPulseStore((s) => s.availableBudgetInr);
  const setBudget = useEcoPulseStore((s) => s.setAvailableBudgetInr);
  const objective = useEcoPulseStore((s) => s.budgetObjective);
  const setObjective = useEcoPulseStore((s) => s.setBudgetObjective);
  const constraints = useEcoPulseStore((s) => s.budgetConstraints);
  const updateConstraints = useEcoPulseStore((s) => s.updateBudgetConstraints);
  const resetBudgetConstraints = useEcoPulseStore((s) => s.resetBudgetConstraints);
  const interventionOverrides = useEcoPulseStore((s) => s.interventionOverrides);
  const setInterventionOverride = useEcoPulseStore((s) => s.setInterventionOverride);
  const resetInterventionOverrides = useEcoPulseStore((s) => s.resetInterventionOverrides);
  const targetReductionPct = useEcoPulseStore((s) => s.targetReductionPct);
  const savedBudgetPlans = useEcoPulseStore((s) => s.savedBudgetPlans);
  const saveBudgetPlan = useEcoPulseStore((s) => s.saveBudgetPlan);
  const deleteBudgetPlan = useEcoPulseStore((s) => s.deleteBudgetPlan);
  const loadBudgetPlan = useEcoPulseStore((s) => s.loadBudgetPlan);
  const setActiveModule = useEcoPulseStore((s) => s.setActiveModule);

  const effectiveCatalog = useMemo<InterventionDefinition[]>(() => {
    return DEFAULT_INTERVENTION_CATALOG.map((item) => {
      const ov = interventionOverrides[item.id];
      if (!ov) return item;
      return {
        ...item,
        ...ov,
        assumptionStatus: 'USER_OVERRIDE',
      };
    });
  }, [interventionOverrides]);

  const result = useMemo(() => {
    if (!snapshot || !registry) return null;
    return runBudgetOptimization({
      snapshot,
      registry,
      catalog: effectiveCatalog,
      availableBudgetInr: budget,
      objective,
      constraints,
      tariffInrPerKwh: tariff,
      targetReductionPct,
    });
  }, [snapshot, registry, effectiveCatalog, budget, objective, constraints, tariff, targetReductionPct]);

  if (loadPhase === 'idle' || loadPhase === 'loading') {
    return (
      <section className="surface-card rounded-xl p-6">
        <LoadingState title="Preparing Budget-Based Carbon Optimizer…" />
      </section>
    );
  }

  if (loadPhase === 'error' || !snapshot || !result) {
    return (
      <section className="surface-card rounded-xl p-6">
        <ErrorState
          title="Budget Optimizer unavailable"
          description={loadError ?? 'Could not load 2027 campus datasets.'}
          onAction={() => void ensureDataLoaded(true)}
        />
      </section>
    );
  }

  const portfolio = result.selectedPortfolio;

  const toggleRequired = (id: string) => {
    const req = constraints.requiredIds;
    const excl = constraints.excludedIds.filter((x) => x !== id);
    const nextReq = req.includes(id) ? req.filter((x) => x !== id) : [...req, id];
    updateConstraints({ requiredIds: nextReq, excludedIds: excl });
  };

  const toggleExcluded = (id: string) => {
    const excl = constraints.excludedIds;
    const req = constraints.requiredIds.filter((x) => x !== id);
    const nextExcl = excl.includes(id) ? excl.filter((x) => x !== id) : [...excl, id];
    updateConstraints({ excludedIds: nextExcl, requiredIds: req });
  };

  const handleSave = () => {
    if (!portfolio) return;
    saveBudgetPlan({
      id: `bp-${Date.now()}-${savedBudgetPlans.length + 1}`,
      name: planName.trim() || `${formatCurrencyINR(budget)} · ${objective}`,
      createdAt: new Date().toLocaleTimeString(),
      budgetInr: budget,
      objective,
      selectedIds: [...portfolio.selectedIds],
      targetReductionPct,
      reportingPeriod: snapshot.periodLabel,
      summary: {
        totalCostInr: portfolio.totalCostInr,
        avoidedKgCo2e: portfolio.totalQuantifiedSavingsKgCo2e,
        reductionPct: portfolio.reductionPct,
        billSavingsInr: portfolio.grossElectricityBillSavingsInr,
        wasteDivertedKg: portfolio.additionalWasteDivertedKg,
      },
    });
    setPlanName('');
  };

  return (
    <div className="space-y-6">
      {/* Disclaimer Header */}
      <section className="surface-card flex flex-wrap items-start justify-between gap-3 rounded-xl p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-domain-transport dark:border-blue-900 dark:bg-blue-950/60">
            <Wallet className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                Budget Optimizer
              </h2>
              <Badge variant="amber">Illustrative Cost Assumptions</Badge>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {INTERVENTION_CATALOG_DISCLAIMER}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={resetBudgetConstraints}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3 text-xs font-medium hover:bg-[var(--bg-surface-subtle)]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset
        </button>
      </section>

      {/* Six Top Summary Cards */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: 'Available Budget', value: formatCurrencyINR(result.availableBudgetInr), accent: '' },
          { label: 'Recommended Spend', value: portfolio ? formatCurrencyINR(portfolio.totalCostInr) : '₹0', accent: '' },
          { label: 'Remaining Budget', value: portfolio ? formatCurrencyINR(portfolio.remainingBudgetInr) : formatCurrencyINR(result.availableBudgetInr), accent: '' },
          { label: 'Carbon Savings', value: portfolio ? `${formatNumber(portfolio.totalQuantifiedSavingsKgCo2e / 1000, 2)} t` : '0 t', accent: 'text-domain-recycling' },
          { label: 'Gross Bill Savings', value: portfolio ? formatCurrencyINR(portfolio.grossElectricityBillSavingsInr) : '₹0', accent: 'text-domain-electricity' },
          { label: 'Carbon Reduction %', value: portfolio ? formatPercent(portfolio.reductionPct, 2) : '0%', accent: 'text-eco-primary dark:text-eco-accent' },
        ].map((card) => (
          <div key={card.label} className="surface-card rounded-xl p-3.5">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {card.label}
            </p>
            <p className={cn('mt-1 font-display text-lg font-bold tabular-nums', card.accent || 'text-[var(--text-primary)]')}>
              {card.value}
            </p>
          </div>
        ))}
      </section>

      {/* Main Two-Column Layout */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT: Controls */}
        <section className="surface-card space-y-5 rounded-xl p-5 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="budget-input" className="font-display text-sm font-bold text-[var(--text-primary)]">
                Investment Budget (INR)
              </label>
              <span className="text-xs font-bold text-eco-primary tabular-nums dark:text-eco-accent">
                {formatCurrencyINR(budget)}
              </span>
            </div>

            <input
              type="range"
              aria-label="Budget slider"
              min={0}
              max={1000000}
              step={5000}
              value={Math.min(1000000, budget)}
              onChange={(e) => setBudget(Number(e.target.value))}
              className="eco-slider mt-3 w-full"
            />

            <input
              id="budget-input"
              type="number"
              min={0}
              step={5000}
              value={budget}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v >= 0) setBudget(v);
              }}
              className="mt-2 h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm font-semibold tabular-nums"
            />

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {QUICK_BUDGETS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setBudget(amt)}
                  className={cn(
                    'rounded-md border px-2.5 py-1 text-[11px] font-semibold tabular-nums',
                    budget === amt
                      ? 'border-eco-primary bg-eco-primary text-white dark:border-eco-accent dark:bg-eco-accent dark:text-slate-950'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)]',
                  )}
                >
                  {formatCurrencyINR(amt)}
                </button>
              ))}
            </div>
          </div>

          {/* Objective selector */}
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Optimization Objective
            </h3>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {OBJECTIVES.map((obj) => (
                <button
                  key={obj.id}
                  type="button"
                  onClick={() => setObjective(obj.id)}
                  className={cn(
                    'rounded-lg border px-3 py-2 text-left text-xs transition-colors',
                    objective === obj.id
                      ? 'border-eco-primary bg-emerald-50 dark:border-eco-accent dark:bg-emerald-950/40'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/40 hover:border-[var(--border-strong)]',
                  )}
                >
                  <div className="font-semibold text-[var(--text-primary)]">{obj.label}</div>
                  <div className="text-[10.5px] text-[var(--text-muted)]">{obj.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Category filter */}
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Category Filter
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'electricity', 'transportation', 'waste'] as Array<'all' | InterventionCategory>).map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => updateConstraints({ categoryFilter: cat })}
                    className={cn(
                      'rounded-full border px-3 py-1 text-[11px] font-medium capitalize',
                      constraints.categoryFilter === cat
                        ? 'border-eco-primary bg-eco-primary text-white dark:border-eco-accent dark:bg-eco-accent dark:text-slate-950'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)]',
                    )}
                  >
                    {cat}
                  </button>
                ),
              )}
            </div>
          </div>

          {/* Target Planner bridge status */}
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/60 p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-[var(--text-primary)]">
                Phase 6 Target ({targetReductionPct}%)
              </strong>
              <button
                type="button"
                onClick={() => setActiveModule('carbon-target-planner')}
                className="text-[11px] font-semibold text-eco-primary hover:underline dark:text-eco-accent"
              >
                Compare →
              </button>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
              {result.targetBridge.message}
            </p>
          </div>
        </section>

        {/* RIGHT: Allocation Chart + Status */}
        <div className="space-y-4 lg:col-span-7">
          {!result.feasible && result.infeasibilityReason && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{result.infeasibilityReason}</span>
            </div>
          )}

          <ChartContainer
            title="Budget Allocation Breakdown"
            subtitle={`Exact subset search: ${result.evaluatedCombinations.toLocaleString('en-IN')} subsets evaluated in ${result.executionTimeMs.toFixed(1)} ms.`}
            badgeText={`${result.budgetFeasibleCombinations.toLocaleString('en-IN')} affordable`}
            heightClassName="h-[290px]"
          >
            <BudgetAllocationDonutChart result={result} />
          </ChartContainer>

          {portfolio && (
            <section className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 text-xs">
              <div className="flex flex-wrap items-center gap-4 tabular-nums">
                <span>
                  Selected: <strong>{portfolio.selectedIds.length}</strong> interventions
                </span>
                <span>
                  Capital/tCO2e: <strong>{portfolio.capitalPerAnnualTonneInr !== null ? formatCurrencyINR(portfolio.capitalPerAnnualTonneInr) : 'N/A'}</strong>
                </span>
                <span>
                  Gross payback: <strong>{portfolio.grossPaybackYears !== null ? `${portfolio.grossPaybackYears.toFixed(1)} yrs` : 'N/A'}</strong>
                </span>
                <span>
                  Waste diverted: <strong>+{formatNumber(portfolio.additionalWasteDivertedKg, 1)} kg</strong>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Plan name…"
                  aria-label="Investment plan name"
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                  className="h-8 w-32 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs"
                />
                <button
                  type="button"
                  onClick={handleSave}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-eco-primary px-3 font-semibold text-white hover:bg-eco-primary-hover"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Save
                </button>
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Recommended Portfolio Table */}
      <section className="surface-card overflow-hidden rounded-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-4">
          <div>
            <h3 className="font-display text-[15px] font-bold text-[var(--text-primary)]">
              Recommended Investment Portfolio
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Incremental benefits account for overlapping activity pools so totals never double count.
            </p>
          </div>
          <Badge variant="emerald">
            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            Optimal Subset
          </Badge>
        </div>

        {!portfolio || portfolio.attributedItems.length === 0 ? (
          <p className="px-5 py-8 text-center text-xs text-[var(--text-muted)]">
            Empty portfolio selected — increase budget or adjust constraints/objective.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/70 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="px-4 py-3">Intervention</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Cost (INR)</th>
                  <th className="px-4 py-3">Incremental CO2e</th>
                  <th className="px-4 py-3">Bill Savings</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {portfolio.attributedItems.map((item) => (
                  <tr key={item.intervention.id} className="align-top">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[var(--text-primary)]">
                        {item.intervention.id} · {item.intervention.name}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {item.intervention.explanation}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          item.intervention.category === 'electricity'
                            ? 'amber'
                            : item.intervention.category === 'transportation'
                              ? 'blue'
                              : 'emerald'
                        }
                      >
                        {item.intervention.category}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-semibold tabular-nums">
                      {formatCurrencyINR(item.intervention.implementationCostInr)}
                    </td>
                    <td className="px-4 py-3 font-semibold text-domain-recycling tabular-nums">
                      {formatNumber(item.incrementalCarbonSavingsKgCo2e, 1)} kg
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      {item.incrementalBillSavingsInr > 0
                        ? formatCurrencyINR(item.incrementalBillSavingsInr)
                        : '—'}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-muted)]">
                      {item.intervention.implementationDuration}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleRequired(item.intervention.id)}
                        className={cn(
                          'mr-1.5 rounded border px-2 py-0.5 text-[10.5px] font-medium',
                          constraints.requiredIds.includes(item.intervention.id)
                            ? 'border-emerald-400 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                            : 'border-[var(--border-subtle)]',
                        )}
                      >
                        {constraints.requiredIds.includes(item.intervention.id) ? 'Required' : 'Require'}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleExcluded(item.intervention.id)}
                        className="rounded border border-rose-200 px-2 py-0.5 text-[10.5px] font-medium text-rose-700 hover:bg-rose-50"
                      >
                        Exclude
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Unselected Interventions */}
      {result.unselected.length > 0 && (
        <section className="surface-card rounded-xl p-5">
          <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
            Unselected Interventions ({result.unselected.length})
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {result.unselected.map((u) => (
              <div key={u.id} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/40 p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)]">{u.name}</span>
                  <span className="tabular-nums text-[var(--text-muted)]">{formatCurrencyINR(u.costInr)}</span>
                </div>
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">{u.reason}</p>
                <div className="mt-2 flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => toggleRequired(u.id)}
                    className="rounded border border-[var(--border-subtle)] px-2 py-0.5 text-[10.5px] hover:bg-[var(--bg-surface)]"
                  >
                    Require
                  </button>
                  {constraints.excludedIds.includes(u.id) && (
                    <button
                      type="button"
                      onClick={() => toggleExcluded(u.id)}
                      className="rounded border border-emerald-300 px-2 py-0.5 text-[10.5px] text-emerald-700"
                    >
                      Restore
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartContainer
          title="Investment vs. Carbon Reduction Frontier"
          subtitle="Monotonic maximum reduction achievable across discrete budget tiers."
          badgeText="Step Frontier"
          heightClassName="h-[280px]"
        >
          <BudgetFrontierChart result={result} />
        </ChartContainer>

        <ChartContainer
          title="Standalone Carbon Efficiency (kg CO2e / INR)"
          subtitle="Individual standalone efficiency (not additive portfolio attribution)."
          badgeText="Capital Efficiency"
          heightClassName="h-[280px]"
        >
          <InterventionEfficiencyChart result={result} />
        </ChartContainer>
      </div>

      <ChartContainer
        title="Budget vs. Target Reduction Gap"
        subtitle="Compares requested target against affordable portfolio and full catalog maximum."
        badgeText="Phase 6 Bridge"
        heightClassName="h-[260px]"
      >
        <BudgetTargetGapChart result={result} />
      </ChartContainer>

      {/* Editable Intervention Catalog */}
      <section className="surface-card rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowCatalogEditor((v) => !v)}
            className="flex items-center gap-1.5 font-display text-sm font-bold text-[var(--text-primary)]"
          >
            Edit Illustrative Intervention Costs
            {showCatalogEditor ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          {Object.keys(interventionOverrides).length > 0 && (
            <button
              type="button"
              onClick={resetInterventionOverrides}
              className="text-xs font-medium text-rose-600 hover:underline"
            >
              Reset Catalog Defaults
            </button>
          )}
        </div>
        {showCatalogEditor && (
          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {effectiveCatalog.map((item) => (
              <label key={item.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/40 px-3 py-2 text-xs">
                <span className="truncate text-[var(--text-secondary)]">{item.id} · {item.name}</span>
                <input
                  type="number"
                  min={0}
                  step={5000}
                  value={item.implementationCostInr}
                  onChange={(e) => {
                    const num = Number(e.target.value);
                    if (Number.isFinite(num) && num >= 0) {
                      setInterventionOverride(item.id, { implementationCostInr: num });
                    }
                  }}
                  className="h-7 w-24 shrink-0 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-right text-xs tabular-nums"
                />
              </label>
            ))}
          </div>
        )}
      </section>

      {/* Expandable Explanation */}
      <section className="surface-card rounded-xl p-5">
        <button
          type="button"
          onClick={() => setShowExplanation((v) => !v)}
          className="flex w-full items-center justify-between text-left"
        >
          <span className="flex items-center gap-2 font-display text-sm font-bold text-[var(--text-primary)]">
            <Info className="h-4 w-4 text-eco-accent" aria-hidden="true" />
            Why was this investment plan selected?
          </span>
          {showExplanation ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>

        {showExplanation && (
          <div className="mt-3 space-y-2 text-xs leading-relaxed text-[var(--text-secondary)]">
            <p>
              EcoPulse evaluated the permitted investment combinations and selected the plan with the highest modeled objective value within your available budget of <strong>{formatCurrencyINR(budget)}</strong>.
            </p>
            <p><strong>Algorithm:</strong> {result.algorithmUsed}</p>
            <p>
              <strong>Statistics:</strong> {result.evaluatedCombinations.toLocaleString('en-IN')} evaluated ·{' '}
              {result.budgetFeasibleCombinations.toLocaleString('en-IN')} budget-feasible ·{' '}
              {result.invalidCombinations.toLocaleString('en-IN')} excluded by rules ·{' '}
              {result.executionTimeMs.toFixed(1)} ms runtime.
            </p>
            <p><strong>Overlap handling:</strong> {result.overlapMethodologyNote}</p>
          </div>
        )}
      </section>

      {/* Saved Investment Plans */}
      {savedBudgetPlans.length > 0 && (
        <section className="surface-card rounded-xl p-5">
          <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
            Saved Investment Plans ({savedBudgetPlans.length})
          </h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[10.5px] uppercase text-[var(--text-muted)]">
                  <th className="py-2 pr-3">Name</th>
                  <th className="px-3 py-2">Budget</th>
                  <th className="px-3 py-2">Cost</th>
                  <th className="px-3 py-2">Avoided (kg)</th>
                  <th className="px-3 py-2">Reduction %</th>
                  <th className="py-2 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {savedBudgetPlans.map((bp) => (
                  <tr key={bp.id}>
                    <td className="py-2 pr-3 font-semibold">{bp.name} {bp.isStale && <Badge variant="amber">Outdated</Badge>}</td>
                    <td className="px-3 py-2 tabular-nums">{formatCurrencyINR(bp.budgetInr)}</td>
                    <td className="px-3 py-2 tabular-nums">{formatCurrencyINR(bp.summary.totalCostInr)}</td>
                    <td className="px-3 py-2 tabular-nums">{formatNumber(bp.summary.avoidedKgCo2e, 1)}</td>
                    <td className="px-3 py-2 tabular-nums">{formatPercent(bp.summary.reductionPct, 2)}</td>
                    <td className="py-2 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => loadBudgetPlan(bp.id)}
                        className="mr-1.5 inline-flex h-7 items-center gap-1 rounded border border-[var(--border-subtle)] px-2 text-[11px]"
                      >
                        <Upload className="h-3 w-3" /> Load
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteBudgetPlan(bp.id)}
                        className="inline-flex h-7 items-center rounded border border-rose-200 px-2 text-rose-700"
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
