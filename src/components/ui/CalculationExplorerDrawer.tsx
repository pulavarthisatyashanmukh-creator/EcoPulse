import { useEffect, useRef } from 'react';
import { AlertTriangle, Calculator, CheckCircle2, X } from 'lucide-react';
import { Badge } from './Badge';
import type { CalculationTrace } from '@/calculations';

interface CalculationExplorerDrawerProps {
  trace: CalculationTrace | null;
  onClose: () => void;
}

export function CalculationExplorerDrawer({
  trace,
  onClose,
}: CalculationExplorerDrawerProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!trace) return;
    closeBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [trace, onClose]);

  if (!trace) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="calc-explorer-title"
    >
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-eco-primary dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
              <Calculator className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="calc-explorer-title"
                className="font-display text-base font-bold text-[var(--text-primary)]"
              >
                {trace.kpiName}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Explainable Calculation Explorer · {trace.reportingPeriod}
              </p>
            </div>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close calculation explorer"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-subtle)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 text-xs">
          <p className="leading-relaxed text-[var(--text-secondary)]">
            {trace.plainEnglishExplanation}
          </p>

          {/* Final Result Highlight */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-800 dark:bg-emerald-950/50">
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-eco-primary dark:text-emerald-300">
              Computed Result
            </div>
            <div className="mt-1 font-display text-xl font-bold text-[var(--text-primary)] tabular-nums">
              {trace.finalResult}
            </div>
            <div className="mt-1 text-[11px] text-[var(--text-muted)]">
              Active filters: {trace.activeFiltersSummary}
            </div>
          </div>

          {/* Active User Overrides */}
          {trace.userOverridesActive.length > 0 && (
            <div className="rounded-lg border border-amber-300 bg-amber-50/80 p-3 dark:border-amber-800 dark:bg-amber-950/50">
              <div className="flex items-center gap-1.5 font-semibold text-amber-900 dark:text-amber-200">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                Custom User Assumptions Active
              </div>
              <ul className="mt-1 list-disc pl-5 text-[11px] text-amber-800 dark:text-amber-300">
                {trace.userOverridesActive.map((o) => (
                  <li key={o}>{o}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Formula & Substitution */}
          <div className="space-y-2">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Formula & Numerical Substitution
            </h3>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/70 p-3 font-mono text-[11px] text-[var(--text-primary)]">
              <div>{trace.formula}</div>
              <div className="mt-1.5 border-t border-[var(--border-subtle)] pt-1.5 text-eco-primary dark:text-emerald-300">
                = {trace.substitution}
              </div>
            </div>
          </div>

          {/* Inputs */}
          <div className="space-y-2">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Relevant Inputs
            </h3>
            <dl className="divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)]">
              {trace.inputs.map((inp) => (
                <div key={inp.label} className="flex items-center justify-between gap-3 px-3 py-2">
                  <dt className="text-[var(--text-muted)]">{inp.label}</dt>
                  <dd className="font-semibold text-[var(--text-primary)] tabular-nums">
                    {inp.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Step-by-step intermediate calculations */}
          <div className="space-y-2">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Step-by-Step Breakdown
            </h3>
            <div className="divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)]">
              {trace.steps.map((st, idx) => (
                <div key={idx} className="px-3 py-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {st.label}
                    </span>
                    <span className="shrink-0 font-semibold text-eco-primary tabular-nums dark:text-eco-accent">
                      {st.result}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    {st.expression}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Sources & Boundary */}
          <div className="space-y-2">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Emission Factor Sources & Boundary
            </h3>
            <p className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/40 p-3 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
              {trace.calculationBoundary}
            </p>
            <ul className="space-y-1">
              {trace.emissionFactorSources.map((src) => (
                <li key={src} className="flex items-start gap-1.5 text-[11px] text-[var(--text-secondary)]">
                  <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-eco-accent" aria-hidden="true" />
                  <span>{src}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Exclusions & Limitations */}
          <div className="space-y-2">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Exclusions & Limitations
            </h3>
            <ul className="space-y-1.5 rounded-lg border border-amber-200 bg-amber-50/50 p-3 text-[11px] leading-relaxed text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              {trace.exclusionsAndLimitations.map((lim) => (
                <li key={lim}>• {lim}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-5 py-3">
          <Badge variant="neutral">Read-Only Live Trace · Press Esc to close</Badge>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-eco-primary px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-eco-primary-hover"
          >
            Done
          </button>
        </div>
      </aside>
    </div>
  );
}
