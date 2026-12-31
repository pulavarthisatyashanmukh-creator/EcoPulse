import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Flame,
  HelpCircle,
  Lightbulb,
  Plus,
  Search,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Badge,
  ChartContainer,
  ErrorState,
  HotspotTablePanel,
  LoadingState,
  WasteCategoryHeatmap,
} from '@/components';
import {
  DEFAULT_INTERVENTION_CATALOG,
  type InterventionDefinition,
} from '@/data/interventionAssumptions';
import { useCampusAnalytics } from '@/hooks';
import {
  evaluateInterventionPortfolio,
  buildBudgetAggregates,
  runBudgetOptimization,
  runTargetOptimization,
} from '@/optimization';
import {
  ALL_DEPARTMENTS,
  computeProgressSummary,
  computeTargetGapAnalysis,
  generateSmartRecommendations,
  type ActionStatus,
  type CampusDepartment,
  type ImplementationStage,
  type PriorityBand,
  type RecommendationCategory,
  type SustainabilityRecommendation,
} from '@/recommendations';
import { useEcoPulseStore } from '@/store';
import { cn, formatCurrencyINR, formatNumber, formatPercent } from '@/utils';

type RecTab = 'actions' | 'hotspots' | 'roadmap' | 'tracker' | 'gap';

const TABS: Array<{ id: RecTab; label: string; icon: typeof Lightbulb }> = [
  { id: 'actions', label: 'Recommended Actions', icon: Lightbulb },
  { id: 'hotspots', label: 'Sustainability Hotspots', icon: Flame },
  { id: 'roadmap', label: 'Action Roadmap', icon: CalendarClock },
  { id: 'tracker', label: 'Progress Tracker', icon: ClipboardCheck },
  { id: 'gap', label: 'Target Gap Analysis', icon: Target },
];

const STAGES: Array<{ id: ImplementationStage; label: string; horizon: string }> = [
  { id: 'immediate', label: 'Stage 1: Immediate', horizon: '0 to 30 days' },
  { id: 'short-term', label: 'Stage 2: Short-Term', horizon: '1 to 3 months' },
  { id: 'medium-term', label: 'Stage 3: Medium-Term', horizon: '3 to 6 months' },
  { id: 'long-term', label: 'Stage 4: Long-Term', horizon: '6 to 12 months' },
];

function getPriorityVariant(band: PriorityBand) {
  if (band === 'High') return 'emerald' as const;
  if (band === 'Medium') return 'blue' as const;
  if (band === 'Low') return 'slate' as const;
  return 'amber' as const;
}

export function SmartRecommendationsPage() {
  const [activeTab, setActiveTab] = useState<RecTab>('actions');
  const [catFilter, setCatFilter] = useState<'all' | RecommendationCategory>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | PriorityBand>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'priority' | 'cost' | 'carbon'>('priority');
  const [explainRec, setExplainRec] = useState<SustainabilityRecommendation | null>(null);
  const [dateError, setDateError] = useState<string | null>(null);

  const { loadPhase, loadError, registry, snapshot, hotspots, wasteHeatmap } =
    useCampusAnalytics();
  const bundle = useEcoPulseStore((s) => s.bundle);
  const ensureDataLoaded = useEcoPulseStore((s) => s.ensureDataLoaded);
  const datasetVersion = useEcoPulseStore((s) => s.datasetVersion);
  const tariff = useEcoPulseStore((s) => s.electricityTariffInrPerKwh);
  const targetPct = useEcoPulseStore((s) => s.targetReductionPct);
  const planningConstraints = useEcoPulseStore((s) => s.planningConstraints);
  const budget = useEcoPulseStore((s) => s.availableBudgetInr);
  const budgetObjective = useEcoPulseStore((s) => s.budgetObjective);
  const budgetConstraints = useEcoPulseStore((s) => s.budgetConstraints);
  const interventionOverrides = useEcoPulseStore((s) => s.interventionOverrides);
  const priorityWeights = useEcoPulseStore((s) => s.priorityWeights);
  const trackedActions = useEcoPulseStore((s) => s.trackedActions);
  const addTrackedAction = useEcoPulseStore((s) => s.addTrackedAction);
  const updateTrackedAction = useEcoPulseStore((s) => s.updateTrackedAction);
  const removeTrackedAction = useEcoPulseStore((s) => s.removeTrackedAction);
  const resetTrackedActions = useEcoPulseStore((s) => s.resetTrackedActions);
  const setActiveModule = useEcoPulseStore((s) => s.setActiveModule);

  const effectiveCatalog = useMemo<InterventionDefinition[]>(() => {
    return DEFAULT_INTERVENTION_CATALOG.map((item) => {
      const ov = interventionOverrides[item.id];
      return ov ? { ...item, ...ov, assumptionStatus: 'USER_OVERRIDE' } : item;
    });
  }, [interventionOverrides]);

  const recommendations = useMemo(() => {
    if (!snapshot || !registry || !bundle) return [];
    return generateSmartRecommendations({
      snapshot,
      registry,
      qualityReport: bundle.qualityReport,
      catalog: effectiveCatalog,
      tariffInrPerKwh: tariff,
      targetReductionPct: targetPct,
      datasetVersion,
      priorityWeights,
    });
  }, [snapshot, registry, bundle, effectiveCatalog, tariff, targetPct, datasetVersion, priorityWeights]);

  const targetResult = useMemo(() => {
    if (!snapshot || !registry) return null;
    return runTargetOptimization(
      snapshot,
      registry,
      targetPct,
      { ...planningConstraints, commuteShiftTarget: 'M05' },
      tariff,
      datasetVersion,
    );
  }, [snapshot, registry, targetPct, planningConstraints, tariff, datasetVersion]);

  const budgetResult = useMemo(() => {
    if (!snapshot || !registry) return null;
    return runBudgetOptimization({
      snapshot,
      registry,
      catalog: effectiveCatalog,
      availableBudgetInr: budget,
      objective: budgetObjective,
      constraints: budgetConstraints,
      tariffInrPerKwh: tariff,
      targetReductionPct: targetPct,
    });
  }, [snapshot, registry, effectiveCatalog, budget, budgetObjective, budgetConstraints, tariff, targetPct]);

  const gapAnalysis = useMemo(() => {
    if (!snapshot || !targetResult || !budgetResult) return null;
    return computeTargetGapAnalysis({
      reportingPeriod: snapshot.periodLabel,
      desiredTargetPct: targetPct,
      targetResult,
      budgetResult,
    });
  }, [snapshot, targetPct, targetResult, budgetResult]);

  // Combined portfolio savings across tracked actions (overlap-safe via Phase 7 evaluator!)
  const trackedPortfolioSavings = useMemo(() => {
    if (!snapshot || !registry) return 0;
    const ids = new Set<string>();
    for (const ta of trackedActions) {
      if (ta.status !== 'Deferred') {
        ta.linkedInterventionIds.forEach((id) => ids.add(id));
      }
    }
    const defs = effectiveCatalog.filter((item) => ids.has(item.id));
    if (defs.length === 0) return 0;
    const agg = buildBudgetAggregates(snapshot, tariff);
    return evaluateInterventionPortfolio(defs, agg, registry, budget, false)
      .totalQuantifiedSavingsKgCo2e;
  }, [snapshot, registry, trackedActions, effectiveCatalog, tariff, budget]);

  if (loadPhase === 'idle' || loadPhase === 'loading') {
    return (
      <section className="surface-card rounded-xl p-6">
        <LoadingState title="Generating rule-based recommendations…" />
      </section>
    );
  }

  if (loadPhase === 'error' || !snapshot || !registry || !gapAnalysis) {
    return (
      <section className="surface-card rounded-xl p-6">
        <ErrorState
          title="Smart Recommendations unavailable"
          description={loadError ?? 'Could not load 2027 datasets.'}
          onAction={() => void ensureDataLoaded(true)}
        />
      </section>
    );
  }

  const progress = computeProgressSummary(trackedActions);
  const highCount = recommendations.filter((r) => r.priority === 'High').length;

  const filteredRecs = recommendations
    .filter((r) => (catFilter === 'all' ? true : r.category === catFilter))
    .filter((r) => (priorityFilter === 'all' ? true : r.priority === priorityFilter))
    .filter((r) => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.summary.toLowerCase().includes(q) ||
        r.suggestedDepartment.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      if (sortBy === 'cost') {
        return (a.estimatedCostInr ?? Infinity) - (b.estimatedCostInr ?? Infinity);
      }
      if (sortBy === 'carbon') {
        return (
          (b.estimatedAnnualCarbonSavingsKgCo2e ?? -1) -
          (a.estimatedAnnualCarbonSavingsKgCo2e ?? -1)
        );
      }
      return (b.priorityScore ?? -1) - (a.priorityScore ?? -1);
    });

  const handleAddToRoadmap = (rec: SustainabilityRecommendation) => {
    addTrackedAction({
      recommendationId: rec.id,
      title: rec.title,
      category: rec.category,
      status: 'Planned',
      department: rec.suggestedDepartment,
      stage: rec.suggestedStage,
      plannedStartDate: null,
      targetCompletionDate: null,
      notes: '',
      linkedInterventionIds: [...rec.applicableInterventionIds],
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="surface-card flex flex-wrap items-start justify-between gap-3 rounded-xl p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-domain-electricity dark:border-amber-900 dark:bg-amber-950/60">
            <Lightbulb className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                Smart Recommendations
              </h2>
              <Badge variant="neutral">Rule-Based Engine + Optimization</Badge>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Transform campus sustainability insights into prioritized and achievable actions.
            </p>
          </div>
        </div>
      </section>

      {/* Six Summary Cards */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: 'Total Actions', value: recommendations.length },
          { label: 'High Priority', value: highCount, accent: 'text-domain-recycling' },
          { label: 'In Progress', value: progress.inProgress, accent: 'text-domain-transport' },
          { label: 'Completed', value: progress.completed, accent: 'text-eco-primary dark:text-eco-accent' },
          { label: 'Roadmap Savings', value: `${formatNumber(trackedPortfolioSavings / 1000, 2)} t`, accent: 'text-domain-electricity' },
          { label: 'Catalog Gap', value: `${formatNumber(gapAnalysis.remainingCatalogPctPointGap, 2)} pp`, accent: 'text-rose-600 dark:text-rose-300' },
        ].map((c) => (
          <div key={c.label} className="surface-card rounded-xl p-3.5">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">{c.label}</p>
            <p className={cn('mt-1 font-display text-lg font-bold tabular-nums', c.accent ?? 'text-[var(--text-primary)]')}>
              {c.value}
            </p>
          </div>
        ))}
      </section>

      {/* Internal Tabs */}
      <div className="surface-card flex flex-wrap gap-1 rounded-xl p-2" role="tablist" aria-label="Smart Recommendations tabs">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(t.id)}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors',
                active
                  ? 'bg-eco-primary text-white dark:bg-eco-accent dark:text-slate-950'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-subtle)]',
              )}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: RECOMMENDED ACTIONS */}
      {activeTab === 'actions' && (
        <div className="space-y-4">
          <section className="surface-card flex flex-wrap items-center gap-2.5 rounded-xl p-4">
            <div className="relative min-w-[190px] flex-1">
              <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                type="search"
                aria-label="Search recommendations"
                placeholder="Search title, summary, or department…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-8 pr-3 text-xs"
              />
            </div>
            <select aria-label="Filter category" value={catFilter} onChange={(e) => setCatFilter(e.target.value as 'all' | RecommendationCategory)} className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs">
              <option value="all">All Categories</option>
              <option value="electricity">Electricity</option>
              <option value="transportation">Transportation</option>
              <option value="waste">Waste & Recycling</option>
              <option value="data-quality">Data Required</option>
            </select>
            <select aria-label="Filter priority" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value as 'all' | PriorityBand)} className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs">
              <option value="all">All Priorities</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
              <option value="Data Required">Data Required</option>
            </select>
            <select aria-label="Sort recommendations" value={sortBy} onChange={(e) => setSortBy(e.target.value as 'priority' | 'cost' | 'carbon')} className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs">
              <option value="priority">Sort: Priority Score</option>
              <option value="cost">Sort: Estimated Cost</option>
              <option value="carbon">Sort: Carbon Savings</option>
            </select>
          </section>

          {filteredRecs.length === 0 ? (
            <div className="surface-card rounded-xl p-10 text-center text-xs text-[var(--text-muted)]">
              No recommendations match the current filter combination.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredRecs.map((rec) => {
                const isTracked = trackedActions.some((t) => t.recommendationId === rec.id);
                return (
                  <article key={rec.id} className="surface-card flex flex-col justify-between rounded-xl p-5">
                    <div>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant={getPriorityVariant(rec.priority)}>
                            {rec.priority}{rec.priorityScore !== null ? ` (${rec.priorityScore.toFixed(0)})` : ''}
                          </Badge>
                          <Badge variant="neutral">{rec.category}</Badge>
                        </div>
                        <span className="text-[10.5px] text-[var(--text-muted)]">{rec.estimatedDuration}</span>
                      </div>

                      <h3 className="mt-2.5 font-display text-sm font-bold text-[var(--text-primary)]">{rec.title}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{rec.supportingEvidence}</p>

                      <div className="mt-3 flex flex-wrap gap-3 text-[11.5px] text-[var(--text-muted)] tabular-nums">
                        {rec.estimatedCostInr !== null && (
                          <span>Cost: <strong className="text-[var(--text-primary)]">{formatCurrencyINR(rec.estimatedCostInr)}</strong></span>
                        )}
                        {rec.estimatedAnnualCarbonSavingsKgCo2e !== null && (
                          <span>Savings: <strong className="text-domain-recycling">{formatNumber(rec.estimatedAnnualCarbonSavingsKgCo2e, 0)} kg CO2e</strong></span>
                        )}
                        {rec.additionalWasteDiversionKg !== null && (
                          <span>Diversion: <strong className="text-domain-recycling">+{formatNumber(rec.additionalWasteDiversionKg, 0)} kg</strong></span>
                        )}
                      </div>
                      <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                        Dept: <strong>{rec.suggestedDepartment}</strong>
                      </p>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                      <button
                        type="button"
                        onClick={() => setExplainRec(rec)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-eco-primary hover:underline dark:text-eco-accent"
                      >
                        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Why this recommendation?
                      </button>

                      <div className="flex gap-1.5">
                        {rec.category === 'data-quality' ? (
                          <button
                            type="button"
                            onClick={() => setActiveModule('assumptions-reports')}
                            className="inline-flex h-7 items-center gap-1 rounded border border-[var(--border-strong)] px-2.5 text-[11px] font-medium"
                          >
                            Open Assumptions <ArrowRight className="h-3 w-3" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isTracked}
                            onClick={() => handleAddToRoadmap(rec)}
                            className={cn(
                              'inline-flex h-7 items-center gap-1 rounded px-2.5 text-[11px] font-semibold',
                              isTracked
                                ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                                : 'bg-eco-primary text-white hover:bg-eco-primary-hover',
                            )}
                          >
                            {isTracked ? <CheckCircle2 className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                            {isTracked ? 'In Roadmap' : 'Add to Roadmap'}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SUSTAINABILITY HOTSPOTS */}
      {activeTab === 'hotspots' && (
        <div className="space-y-6">
          <HotspotTablePanel
            hotspots={hotspots}
            onNavigateDomain={() => setActiveModule('environmental-analytics')}
          />
          {wasteHeatmap && (
            <ChartContainer
              title="Waste Category × Location Recycling Matrix"
              subtitle="Click any location inside Environmental Analytics for deeper material breakdowns."
              badgeText="Heatmap"
              heightClassName="h-auto"
            >
              <WasteCategoryHeatmap matrix={wasteHeatmap} />
            </ChartContainer>
          )}
        </div>
      )}

      {/* TAB 3: ACTION ROADMAP (4 Horizons) */}
      {activeTab === 'roadmap' && (
        <div className="space-y-4">
          {STAGES.map((stage) => {
            const stageRecs = recommendations.filter((r) => r.suggestedStage === stage.id);
            return (
              <section key={stage.id} className="surface-card rounded-xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">{stage.label}</h3>
                    <p className="text-[11.5px] text-[var(--text-muted)]">Planning horizon assumption: {stage.horizon}</p>
                  </div>
                  <Badge variant="neutral">{stageRecs.length} action(s)</Badge>
                </div>

                {stageRecs.length === 0 ? (
                  <p className="mt-3 text-xs text-[var(--text-muted)]">No actions assigned to this horizon.</p>
                ) : (
                  <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
                    {stageRecs.map((rec) => {
                      const isTracked = trackedActions.some((t) => t.recommendationId === rec.id);
                      return (
                        <div key={rec.id} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/40 p-3 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-semibold text-[var(--text-primary)]">{rec.title}</span>
                            <Badge variant={getPriorityVariant(rec.priority)}>{rec.priority}</Badge>
                          </div>
                          <p className="mt-1 text-[11px] text-[var(--text-muted)]">{rec.suggestedDepartment} · {rec.estimatedDuration}</p>
                          <button
                            type="button"
                            disabled={isTracked}
                            onClick={() => handleAddToRoadmap(rec)}
                            className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-eco-primary hover:underline disabled:opacity-50 dark:text-eco-accent"
                          >
                            {isTracked ? 'Tracked' : '+ Add to Progress Tracker'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* TAB 4: PROGRESS TRACKER */}
      {activeTab === 'tracker' && (
        <div className="space-y-4">
          <section className="surface-card rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                  Implementation Progress ({formatPercent(progress.completionPct, 1)})
                </h3>
                <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">
                  {progress.deferredPolicyNote} Marking an action Completed never modifies original measured baseline data.
                </p>
              </div>
              {trackedActions.length > 0 && (
                <button
                  type="button"
                  onClick={resetTrackedActions}
                  className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                >
                  Clear Tracker
                </button>
              )}
            </div>

            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-subtle)]">
              <div className="h-full rounded-full bg-eco-accent transition-all" style={{ width: `${progress.completionPct}%` }} />
            </div>

            <p className="mt-2 text-[11px] text-[var(--text-muted)]">
              Implementation recorded. Environmental outcome verification requires updated activity data.
            </p>
            {dateError && (
              <p className="mt-2 flex items-center gap-1 text-xs text-rose-600">
                <AlertTriangle className="h-3.5 w-3.5" /> {dateError}
              </p>
            )}
          </section>

          {trackedActions.length === 0 ? (
            <div className="surface-card rounded-xl p-10 text-center text-xs text-[var(--text-muted)]">
              No actions added yet. Open <strong>Recommended Actions</strong> or <strong>Action Roadmap</strong> and click <strong>Add to Roadmap</strong>.
            </div>
          ) : (
            <div className="surface-card overflow-x-auto rounded-xl">
              <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/70 text-[10.5px] uppercase text-[var(--text-muted)]">
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Start Date</th>
                    <th className="px-4 py-3">Target Date</th>
                    <th className="px-4 py-3 text-right">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {trackedActions.map((ta) => (
                    <tr key={ta.recommendationId}>
                      <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">{ta.title}</td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Status for ${ta.title}`}
                          value={ta.status}
                          onChange={(e) => {
                            setDateError(null);
                            updateTrackedAction(ta.recommendationId, { status: e.target.value as ActionStatus });
                          }}
                          className="h-8 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs"
                        >
                          {(['Suggested', 'Planned', 'In Progress', 'Completed', 'Deferred'] as ActionStatus[]).map((st) => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Department for ${ta.title}`}
                          value={ta.department}
                          onChange={(e) =>
                            updateTrackedAction(ta.recommendationId, { department: e.target.value as CampusDepartment })
                          }
                          className="h-8 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs"
                        >
                          {ALL_DEPARTMENTS.map((d) => (
                            <option key={d} value={d}>{d}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="date"
                          aria-label={`Start date for ${ta.title}`}
                          value={ta.plannedStartDate ?? ''}
                          onChange={(e) => {
                            const res = updateTrackedAction(ta.recommendationId, { plannedStartDate: e.target.value || null });
                            setDateError(res.ok ? null : res.error ?? null);
                          }}
                          className="h-8 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="date"
                          aria-label={`Target date for ${ta.title}`}
                          value={ta.targetCompletionDate ?? ''}
                          onChange={(e) => {
                            const res = updateTrackedAction(ta.recommendationId, { targetCompletionDate: e.target.value || null });
                            setDateError(res.ok ? null : res.error ?? null);
                          }}
                          className="h-8 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs"
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => removeTrackedAction(ta.recommendationId)}
                          aria-label={`Remove ${ta.title}`}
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
          )}
        </div>
      )}

      {/* TAB 5: TARGET GAP ANALYSIS */}
      {activeTab === 'gap' && (
        <div className="space-y-6">
          <section className="surface-card rounded-xl p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <Badge variant={gapAnalysis.classification === 'ACHIEVABLE_WITHIN_BUDGET' ? 'emerald' : 'amber'}>
                  {gapAnalysis.classification.replace(/_/g, ' ')}
                </Badge>
                <h3 className="mt-2 font-display text-base font-bold text-[var(--text-primary)]">
                  {gapAnalysis.headline}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {gapAnalysis.plainEnglishExplanation}
                </p>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setActiveModule('carbon-target-planner')} className="rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-xs font-medium">
                  Target Planner
                </button>
                <button type="button" onClick={() => setActiveModule('budget-optimizer')} className="rounded-lg bg-eco-primary px-3 py-1.5 text-xs font-semibold text-white">
                  Budget Optimizer
                </button>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/50 p-3 text-xs tabular-nums">
                <div className="text-[var(--text-muted)]">Desired Target</div>
                <div className="mt-0.5 font-display text-lg font-bold">{formatPercent(gapAnalysis.desiredTargetPct, 1)}</div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/50 p-3 text-xs tabular-nums">
                <div className="text-[var(--text-muted)]">Activity Model Max</div>
                <div className="mt-0.5 font-display text-lg font-bold text-eco-primary dark:text-eco-accent">{gapAnalysis.activityModelMaxPct !== null ? formatPercent(gapAnalysis.activityModelMaxPct, 2) : '—'}</div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/50 p-3 text-xs tabular-nums">
                <div className="text-[var(--text-muted)]">Catalog Max</div>
                <div className="mt-0.5 font-display text-lg font-bold text-domain-transport">{gapAnalysis.catalogMaxPct !== null ? formatPercent(gapAnalysis.catalogMaxPct, 2) : '—'}</div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/50 p-3 text-xs tabular-nums">
                <div className="text-[var(--text-muted)]">Catalog Carbon Gap</div>
                <div className="mt-0.5 font-display text-lg font-bold text-rose-600 dark:text-rose-300">{formatNumber(gapAnalysis.remainingCatalogCarbonGapKgCo2e, 1)} kg</div>
              </div>
            </div>

            <div className="mt-5 h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={[
                    { label: 'Affordable in Budget', pct: gapAnalysis.budgetAffordablePct, color: '#2563EB' },
                    { label: 'Catalog Maximum', pct: gapAnalysis.catalogMaxPct ?? 0, color: '#059669' },
                    { label: 'Desired Target', pct: gapAnalysis.desiredTargetPct, color: '#064E3B' },
                    { label: 'Activity Model Max', pct: gapAnalysis.activityModelMaxPct ?? 0, color: '#D97706' },
                  ]}
                  margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                  <YAxis tickFormatter={(v) => `${v}%`} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <Tooltip formatter={(v) => [formatPercent(Number(v), 2), 'Reduction %']} />
                  <Bar dataKey="pct" radius={[6, 6, 0, 0]} maxBarSize={56}>
                    {[0, 1, 2, 3].map((i) => (
                      <Cell key={i} fill={['#2563EB', '#059669', '#064E3B', '#D97706'][i]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {gapAnalysis.suggestedAdditionalMeasures.length > 0 && (
              <div className="mt-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/40 p-3.5 text-xs">
                <strong className="text-[var(--text-primary)]">Recommended Additional Evaluations:</strong>
                <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[var(--text-secondary)]">
                  {gapAnalysis.suggestedAdditionalMeasures.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Recommendation Explanation Drawer */}
      {explainRec && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={`Explanation for ${explainRec.title}`}>
          <div className="fixed inset-0 bg-black/40" onClick={() => setExplainRec(null)} />
          <aside className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl">
            <div className="flex items-start justify-between border-b border-[var(--border-subtle)] px-5 py-4">
              <div>
                <Badge variant={getPriorityVariant(explainRec.priority)}>{explainRec.priority}</Badge>
                <h3 className="mt-1.5 font-display text-base font-bold text-[var(--text-primary)]">{explainRec.title}</h3>
              </div>
              <button type="button" onClick={() => setExplainRec(null)} aria-label="Close explanation" className="rounded-lg border border-[var(--border-subtle)] p-1.5">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs leading-relaxed text-[var(--text-secondary)]">
              <div><strong className="text-[var(--text-primary)]">Problem Identified:</strong> {explainRec.problemIdentified}</div>
              <div><strong className="text-[var(--text-primary)]">Supporting Evidence:</strong> {explainRec.supportingEvidence}</div>
              <div><strong className="text-[var(--text-primary)]">Priority Calculation:</strong> {explainRec.priorityBreakdown.explanation}</div>
              <div><strong className="text-[var(--text-primary)]">Emission Factors:</strong> {explainRec.relevantEmissionFactors.join(', ') || 'None'}</div>
              <div><strong className="text-[var(--text-primary)]">Boundary:</strong> {explainRec.calculationBoundary}</div>
              <div><strong className="text-[var(--text-primary)]">Recommended Action:</strong> {explainRec.recommendedAction}</div>
              <div><strong className="text-[var(--text-primary)]">Department & Horizon:</strong> {explainRec.suggestedDepartment} · {explainRec.estimatedDuration}</div>
              <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3 text-[11px] dark:border-amber-900 dark:bg-amber-950/30">
                <strong>Limitations:</strong>
                <ul className="mt-1 list-disc pl-4">
                  {explainRec.dataLimitations.map((l) => <li key={l}>{l}</li>)}
                </ul>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
