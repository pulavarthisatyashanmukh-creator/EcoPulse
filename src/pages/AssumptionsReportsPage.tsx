import { Fragment, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calculator,
  CheckCircle2,
  Download,
  ExternalLink,
  FlaskConical,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Badge,
  EnvironmentalCoveragePanel,
  ErrorState,
  LoadingState,
} from '@/components';
import { useCampusAnalytics } from '@/hooks';
import { useEcoPulseStore } from '@/store';
import { cn, formatNumber, serializeToSafeCsv, triggerTextDownload } from '@/utils';

type AssumptionsTab =
  | 'factors'
  | 'methodology'
  | 'coverage'
  | 'sensitivity'
  | 'settings';

type FactorCategoryFilter =
  | 'all'
  | 'Electricity'
  | 'Transportation'
  | 'Waste'
  | 'unassigned';

const TABS: Array<{ id: AssumptionsTab; label: string; icon: typeof FlaskConical }> = [
  { id: 'factors', label: 'Emission Factors', icon: FlaskConical },
  { id: 'methodology', label: 'Calculation Methodology', icon: BookOpen },
  { id: 'coverage', label: 'Environmental Coverage', icon: ShieldAlert },
  { id: 'sensitivity', label: 'Sensitivity Analysis', icon: TrendingUp },
  { id: 'settings', label: 'Assumption Settings', icon: SlidersHorizontal },
];

export function AssumptionsReportsPage() {
  const [activeTab, setActiveTab] = useState<AssumptionsTab>('factors');
  const [catFilter, setCatFilter] = useState<FactorCategoryFilter>('all');
  const [expandedFactorId, setExpandedFactorId] = useState<string | null>(null);
  const [draftOverrides, setDraftOverrides] = useState<
    Record<string, { value: string; reason: string }>
  >({});

  const { loadPhase, loadError, registry, snapshot, sensitivity } =
    useCampusAnalytics();

  const bundle = useEcoPulseStore((s) => s.bundle);
  const ensureDataLoaded = useEcoPulseStore((s) => s.ensureDataLoaded);
  const tariff = useEcoPulseStore((s) => s.electricityTariffInrPerKwh);
  const setTariff = useEcoPulseStore((s) => s.setElectricityTariffInrPerKwh);
  const factorOverrides = useEcoPulseStore((s) => s.factorOverrides);
  const factorOverrideReasons = useEcoPulseStore((s) => s.factorOverrideReasons);
  const setFactorOverride = useEcoPulseStore((s) => s.setFactorOverride);
  const resetAllAssumptions = useEcoPulseStore((s) => s.resetAllAssumptions);
  const sensitivityPct = useEcoPulseStore((s) => s.sensitivityPct);
  const setSensitivityPct = useEcoPulseStore((s) => s.setSensitivityPct);
  const openDrawer = useEcoPulseStore((s) => s.setActiveCalculationDrawerKpiId);
  const setExportModalOpen = useEcoPulseStore((s) => s.setExportModalOpen);

  if (loadPhase === 'idle' || loadPhase === 'loading') {
    return (
      <section className="surface-card rounded-xl p-6">
        <LoadingState title="Loading Assumptions & Transparency Center…" />
      </section>
    );
  }

  if (loadPhase === 'error' || !registry || !snapshot || !bundle) {
    return (
      <section className="surface-card rounded-xl p-6">
        <ErrorState
          title="Assumptions & Reports unavailable"
          description={loadError ?? 'Could not load campus_emission_factors_assumptions.csv.'}
          onAction={() => void ensureDataLoaded(true)}
        />
      </section>
    );
  }

  const factors = registry.all;
  const filteredFactors = factors.filter((f) => {
    if (catFilter === 'all') return true;
    if (catFilter === 'unassigned') return f.status === 'NOT_ASSIGNED';
    return f.category === catFilter;
  });

  const baseFactorsById = new Map(
    bundle.emissionFactors.map((f) => [f.factorId, f]),
  );

  const handleExportActiveAssumptions = () => {
    const csv = serializeToSafeCsv(
      ['factor_id', 'applicable_item', 'original_value', 'active_value', 'unit', 'classification', 'override_reason'],
      factors.map((f) => {
        const orig = baseFactorsById.get(f.factorId);
        return [
          f.factorId,
          f.applicableItem,
          orig?.rawFactorValue ?? '',
          f.factorValue !== null ? f.factorValue : 'NOT_ASSIGNED',
          f.factorUnit,
          f.classification,
          factorOverrideReasons[f.factorId] ?? '',
        ];
      }),
    );
    triggerTextDownload(csv, 'ecopulse_active_assumptions.csv');
  };

  const hasOverrides = Object.keys(factorOverrides).length > 0;

  return (
    <div className="space-y-6">
      <div className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-xl p-2">
        <div role="tablist" aria-label="Assumptions and transparency tabs" className="flex flex-wrap gap-1">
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
                  'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors',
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

        <div className="flex items-center gap-2 px-2">
          {hasOverrides && (
            <Badge variant="amber">
              {Object.keys(factorOverrides).length} User Override(s)
            </Badge>
          )}
          <button
            type="button"
            onClick={() => setExportModalOpen(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-eco-primary px-3 text-xs font-semibold text-white transition-colors hover:bg-eco-primary-hover"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export PDF Report
          </button>
        </div>
      </div>

      {/* TAB 1: EMISSION FACTOR LIBRARY */}
      {activeTab === 'factors' && (
        <section className="surface-card overflow-hidden rounded-xl">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['all', `All Factors (${factors.length})`],
                  ['Electricity', 'Electricity'],
                  ['Transportation', 'Transportation'],
                  ['Waste', 'Waste'],
                  ['unassigned', 'Unassigned Factors'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCatFilter(id)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-[11px] font-medium transition-colors',
                    catFilter === id
                      ? 'border-eco-primary bg-eco-primary text-white dark:border-eco-accent dark:bg-eco-accent dark:text-slate-950'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleExportActiveAssumptions}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3 text-xs font-medium hover:bg-[var(--bg-surface-subtle)]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/70 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Applicable Item</th>
                  <th className="px-4 py-3">Value & Unit</th>
                  <th className="px-4 py-3">Classification</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredFactors.map((factor) => {
                  const expanded = expandedFactorId === factor.factorId;
                  return (
                    <Fragment key={factor.factorId}>
                      <tr className="align-top hover:bg-[var(--bg-surface-subtle)]/30">
                        <td className="px-4 py-3 font-mono text-[11px] font-semibold">{factor.factorId}</td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[var(--text-primary)]">{factor.applicableItem}</div>
                          <div className="text-[11px] text-[var(--text-muted)]">{factor.category}</div>
                        </td>
                        <td className="px-4 py-3 tabular-nums">
                          {factor.factorValue !== null ? (
                            <>
                              <div className="font-semibold text-[var(--text-primary)]">{factor.factorValue}</div>
                              <div className="text-[11px] text-[var(--text-muted)]">{factor.factorUnit}</div>
                            </>
                          ) : (
                            <span className="font-mono text-[11px] text-[var(--text-muted)]">NOT_ASSIGNED</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {factor.classification === 'NOT_ASSIGNED' ? (
                            <Badge variant="amber"><AlertTriangle className="h-3 w-3" aria-hidden="true" /> Not Assigned</Badge>
                          ) : factor.classification === 'USER_OVERRIDE' ? (
                            <Badge variant="blue">User Override</Badge>
                          ) : factor.classification === 'PROVISIONAL_REFERENCE' ? (
                            <Badge variant="blue">Provisional Factor</Badge>
                          ) : factor.classification === 'MODELLING_ASSUMPTION' ? (
                            <Badge variant="slate">Modelling Assumption</Badge>
                          ) : (
                            <Badge variant="emerald"><CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Dataset Ref</Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 text-[11.5px]">
                          <div className="text-[var(--text-primary)]">
                            {factor.sourceName}
                            {factor.sourceYear && factor.sourceYear !== 'NOT_AVAILABLE' && ` (${factor.sourceYear})`}
                          </div>
                          {factor.sourceUrl && (
                            <a
                              href={factor.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-eco-primary hover:underline dark:text-eco-accent"
                            >
                              Provided link <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setExpandedFactorId(expanded ? null : factor.factorId)}
                            className="text-[11px] font-semibold text-eco-primary hover:underline dark:text-eco-accent"
                          >
                            {expanded ? 'Hide' : 'Expand'}
                          </button>
                        </td>
                      </tr>
                      {expanded && (
                        <tr className="bg-[var(--bg-surface-subtle)]/40">
                          <td colSpan={6} className="px-4 py-3 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
                            <div><strong>Formula (display only):</strong> <code className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[11px]">{factor.calculationFormula}</code></div>
                            <div className="mt-1"><strong>Scope boundary:</strong> {factor.scopeBoundary}</div>
                            <div className="mt-1"><strong>Usage note:</strong> {factor.usageNote}</div>
                            {factorOverrideReasons[factor.factorId] && (
                              <div className="mt-1 text-domain-transport"><strong>Override reason:</strong> {factorOverrideReasons[factor.factorId]}</div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 2: CALCULATION METHODOLOGY */}
      {activeTab === 'methodology' && (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[
            { id: 'total-co2e', title: 'Estimated Quantified Footprint', desc: 'Sum of grid electricity CO2 (treated as CO2e), lifecycle transport proxies, and optional organic treatment.' },
            { id: 'recycling-rate', title: 'Weighted Recycling Rate', desc: 'Sum(recycled_waste_kg) ÷ Sum(total_waste_kg) × 100. Row percentages are never averaged.' },
            { id: 'projected-savings', title: 'Potential Carbon Savings', desc: 'Avoided electricity CO2 + avoided private transport CO2e relative to immutable baseline.' },
            { id: 'per-student-impact', title: 'Per-Student Impact', desc: 'Quantified footprint ÷ validated enrolled student population (verified across dates).' },
            { id: 'cost-efficiency', title: 'Electricity Bill Savings', desc: 'Electricity kWh saved × editable illustrative INR tariff assumption.' },
            { id: 'campus-ecoscore', title: 'Campus EcoScore', desc: 'Internal weighted indicator across energy intensity, green commute share, and recycling rate.' },
          ].map((item) => (
            <article key={item.id} className="surface-card flex flex-col justify-between rounded-xl p-5">
              <div>
                <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">{item.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">{item.desc}</p>
              </div>
              <button
                type="button"
                onClick={() => openDrawer(item.id)}
                className="mt-4 inline-flex h-8 w-fit items-center gap-1.5 rounded-lg bg-eco-primary px-3 text-xs font-semibold text-white hover:bg-eco-primary-hover"
              >
                <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
                Open Calculation Explorer
              </button>
            </article>
          ))}
        </section>
      )}

      {/* TAB 3: ENVIRONMENTAL COVERAGE */}
      {activeTab === 'coverage' && (
        <EnvironmentalCoveragePanel
          snapshot={snapshot}
          onOpenMethodology={() => setActiveTab('methodology')}
        />
      )}

      {/* TAB 4: SENSITIVITY ANALYSIS */}
      {activeTab === 'sensitivity' && sensitivity && (
        <section className="surface-card rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-[15px] font-bold text-[var(--text-primary)]">
                  Illustrative Emission Factor Sensitivity (±{sensitivity.sensitivityPct}%)
                </h2>
                <Badge variant="amber">Illustrative Scenario Only</Badge>
              </div>
              <p className="mt-1 text-xs text-[var(--text-muted)]">{sensitivity.disclaimer}</p>
            </div>
            <button
              type="button"
              onClick={() => setSensitivityPct(10)}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-strong)] px-3 text-xs font-medium hover:bg-[var(--bg-surface-subtle)]"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset (±10%)
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-4">
            <label htmlFor="sensitivity-slider" className="text-xs font-semibold text-[var(--text-secondary)]">
              Factor Variation Range: ±{sensitivityPct}%
            </label>
            <input
              id="sensitivity-slider"
              type="range"
              min={0}
              max={30}
              step={1}
              value={sensitivityPct}
              onChange={(e) => setSensitivityPct(Number(e.target.value))}
              className="eco-slider w-56"
            />
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/50 p-3.5">
              <div className="text-[10.5px] font-semibold uppercase text-[var(--text-muted)]">Lower Estimate</div>
              <div className="mt-1 font-display text-lg font-bold text-domain-recycling tabular-nums">
                {sensitivity.lowerEstimateKgCo2e !== null ? `${formatNumber(sensitivity.lowerEstimateKgCo2e / 1000, 2)} t` : '—'}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/50 p-3.5">
              <div className="text-[10.5px] font-semibold uppercase text-[var(--text-muted)]">Current Estimate</div>
              <div className="mt-1 font-display text-lg font-bold text-[var(--text-primary)] tabular-nums">
                {sensitivity.currentEstimateKgCo2e !== null ? `${formatNumber(sensitivity.currentEstimateKgCo2e / 1000, 2)} t` : '—'}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/50 p-3.5">
              <div className="text-[10.5px] font-semibold uppercase text-[var(--text-muted)]">Upper Estimate</div>
              <div className="mt-1 font-display text-lg font-bold text-domain-electricity tabular-nums">
                {sensitivity.upperEstimateKgCo2e !== null ? `${formatNumber(sensitivity.upperEstimateKgCo2e / 1000, 2)} t` : '—'}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/50 p-3.5">
              <div className="text-[10.5px] font-semibold uppercase text-[var(--text-muted)]">Most Influential Factor</div>
              <div className="mt-1 text-xs font-bold text-[var(--text-primary)]">
                {sensitivity.mostInfluentialFactor
                  ? `${sensitivity.mostInfluentialFactor.factorId} · ${sensitivity.mostInfluentialFactor.label}`
                  : '—'}
              </div>
            </div>
          </div>

          <div className="mt-5 h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={sensitivity.rankedFactorImpacts.map((f) => ({
                  name: `${f.factorId} ${f.label}`,
                  deltaTonnes: f.deltaFromCurrentKgCo2e / 1000,
                }))}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 20, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" horizontal={false} />
                <XAxis type="number" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} tickFormatter={(v) => `±${v}t`} />
                <YAxis type="category" dataKey="name" width={160} tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                <Tooltip formatter={(v) => [`±${formatNumber(Number(v), 2)} tCO2e`, 'Impact']} />
                <Bar dataKey="deltaTonnes" fill="#D97706" radius={[0, 5, 5, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <p className="mt-3 text-[11px] text-[var(--text-muted)]">{sensitivity.excludedFactorsNote}</p>
        </section>
      )}

      {/* TAB 5: EDITABLE ASSUMPTION SETTINGS */}
      {activeTab === 'settings' && (
        <div className="space-y-6">
          <section className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-xl p-5">
            <div>
              <h2 className="font-display text-[15px] font-bold text-[var(--text-primary)]">
                Editable Assumptions & Factor Overrides
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Original CSV values remain immutable. Overrides are stored separately in browser preferences and clearly marked as user assumptions.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleExportActiveAssumptions}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3 text-xs font-medium hover:bg-[var(--bg-surface-subtle)]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export Active Assumptions
              </button>
              <button
                type="button"
                onClick={() => {
                  resetAllAssumptions();
                  setDraftOverrides({});
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-rose-200 px-3 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset All
              </button>
            </div>
          </section>

          <section className="surface-card rounded-xl p-5">
            <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
              Illustrative Electricity Tariff
            </h3>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
              <label htmlFor="settings-tariff" className="text-[var(--text-secondary)]">
                Tariff (INR / kWh, modelling assumption):
              </label>
              <input
                id="settings-tariff"
                type="number"
                min={0}
                max={50}
                step={0.5}
                value={tariff}
                onChange={(e) => setTariff(Number(e.target.value))}
                className="h-9 w-28 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 font-semibold tabular-nums"
              />
            </div>
          </section>

          <section className="surface-card overflow-hidden rounded-xl">
            <div className="border-b border-[var(--border-subtle)] px-5 py-3.5">
              <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                Supported Emission Factor Overrides (EF001–EF009)
              </h3>
              <p className="text-[11.5px] text-[var(--text-muted)]">
                EF010–EF014 remain locked as NOT_ASSIGNED to prevent unsupported emissions calculations.
              </p>
            </div>

            <div className="divide-y divide-[var(--border-subtle)]">
              {bundle.emissionFactors
                .filter((orig) => orig.status === 'ASSIGNED')
                .map((orig) => {
                  const activeVal = factorOverrides[orig.factorId] ?? orig.factorValue;
                  const draft = draftOverrides[orig.factorId] ?? {
                    value: String(activeVal ?? ''),
                    reason: factorOverrideReasons[orig.factorId] ?? '',
                  };
                  const isOverridden = factorOverrides[orig.factorId] !== undefined;

                  return (
                    <div key={orig.factorId} className="grid grid-cols-1 items-center gap-3 px-5 py-3.5 lg:grid-cols-12">
                      <div className="lg:col-span-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold">{orig.factorId}</span>
                          <span className="text-xs font-semibold text-[var(--text-primary)]">{orig.applicableItem}</span>
                          {isOverridden && <Badge variant="blue">Overridden</Badge>}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          Original: {orig.factorValue} {orig.factorUnit}
                        </div>
                      </div>

                      <div className="lg:col-span-2">
                        <input
                          type="number"
                          aria-label={`Override value for ${orig.factorId}`}
                          min={0}
                          step="any"
                          value={draft.value}
                          onChange={(e) =>
                            setDraftOverrides((prev) => ({
                              ...prev,
                              [orig.factorId]: { ...draft, value: e.target.value },
                            }))
                          }
                          className="h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs tabular-nums"
                        />
                      </div>

                      <div className="lg:col-span-4">
                        <input
                          type="text"
                          placeholder="Reason for override"
                          aria-label={`Override reason for ${orig.factorId}`}
                          value={draft.reason}
                          onChange={(e) =>
                            setDraftOverrides((prev) => ({
                              ...prev,
                              [orig.factorId]: { ...draft, reason: e.target.value },
                            }))
                          }
                          className="h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs"
                        />
                      </div>

                      <div className="flex gap-1.5 lg:col-span-2 lg:justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            const num = Number(draft.value);
                            if (Number.isFinite(num) && num >= 0) {
                              setFactorOverride(orig.factorId, num, draft.reason);
                            }
                          }}
                          className="h-8 rounded-md bg-eco-primary px-2.5 text-[11px] font-semibold text-white hover:bg-eco-primary-hover"
                        >
                          Apply
                        </button>
                        {isOverridden && (
                          <button
                            type="button"
                            onClick={() => {
                              setFactorOverride(orig.factorId, null);
                              setDraftOverrides((prev) => {
                                const next = { ...prev };
                                delete next[orig.factorId];
                                return next;
                              });
                            }}
                            className="h-8 rounded-md border border-[var(--border-subtle)] px-2 text-[11px] hover:bg-[var(--bg-surface-subtle)]"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
