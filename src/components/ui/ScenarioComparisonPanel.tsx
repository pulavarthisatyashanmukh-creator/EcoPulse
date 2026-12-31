import { ArrowRight, SlidersHorizontal } from 'lucide-react';
import { Badge } from './Badge';
import type { DomainCategory, ScenarioComparisonRow, ScenarioInputs } from '@/types';
import { cn } from '@/utils';

interface ScenarioComparisonPanelProps {
  rows: ScenarioComparisonRow[];
  scenarioInputs: ScenarioInputs;
  onOpenSimulator?: () => void;
  className?: string;
}

const DOMAIN_DOT: Record<DomainCategory, string> = {
  electricity: 'bg-domain-electricity',
  transportation: 'bg-domain-transport',
  recycling: 'bg-domain-recycling',
  overall: 'bg-eco-accent',
};

export function ScenarioComparisonPanel({
  rows,
  scenarioInputs,
  onOpenSimulator,
  className,
}: ScenarioComparisonPanelProps) {
  const hasAdjustments =
    scenarioInputs.electricityReductionPct > 0 ||
    scenarioInputs.recyclingIncreasePct > 0 ||
    scenarioInputs.greenCommutingShiftPct > 0;

  return (
    <section
      className={cn(
        'surface-card flex flex-col rounded-xl p-4 sm:p-5',
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-[15px] font-bold text-[var(--text-primary)]">
              Baseline vs. Proposed Scenario
            </h3>
            <Badge variant={hasAdjustments ? 'emerald' : 'neutral'}>
              {hasAdjustments ? 'Scenario Active' : 'Baseline (0%)'}
            </Badge>
          </div>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Live recalculation from cached 2027 dataset summaries. Unavailable waste CO2e is never displayed as zero.
          </p>
        </div>

        {onOpenSimulator && (
          <button
            type="button"
            onClick={onOpenSimulator}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-subtle)]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-eco-accent" aria-hidden="true" />
            Adjust Levers
          </button>
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/70 px-3 py-2">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">
            Electricity Reduction
          </div>
          <div className="mt-0.5 text-sm font-bold text-domain-electricity tabular-nums">
            -{scenarioInputs.electricityReductionPct}%
          </div>
        </div>
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/70 px-3 py-2">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">
            Green Commuting Shift
          </div>
          <div className="mt-0.5 text-sm font-bold text-domain-transport tabular-nums">
            +{scenarioInputs.greenCommutingShiftPct}%
          </div>
        </div>
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/70 px-3 py-2">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">
            Recycling Increase
          </div>
          <div className="mt-0.5 text-sm font-bold text-domain-recycling tabular-nums">
            +{scenarioInputs.recyclingIncreasePct} pp
          </div>
        </div>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[580px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <th className="py-2.5 pr-3">Metric</th>
              <th className="px-3 py-2.5">Baseline</th>
              <th className="px-2 py-2.5 text-center" aria-hidden="true" />
              <th className="px-3 py-2.5">Proposed</th>
              <th className="px-3 py-2.5">Change</th>
              <th className="py-2.5 pl-3">Note</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {rows.map((row) => (
              <tr key={row.id} className="align-top">
                <td className="py-3 pr-3">
                  <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                    <span
                      className={cn('h-2 w-2 shrink-0 rounded-full', DOMAIN_DOT[row.domain])}
                      aria-hidden="true"
                    />
                    <span>{row.metric}</span>
                  </div>
                  <div className="mt-0.5 pl-4 text-[11px] text-[var(--text-muted)]">
                    {row.unit}
                  </div>
                </td>
                <td className="px-3 py-3 text-[var(--text-secondary)] tabular-nums">
                  {row.baselineLabel}
                </td>
                <td className="px-2 py-3 text-center text-[var(--text-muted)]">
                  <ArrowRight className="mx-auto h-3.5 w-3.5" aria-hidden="true" />
                </td>
                <td className="px-3 py-3 font-medium text-[var(--text-primary)] tabular-nums">
                  {row.proposedLabel}
                </td>
                <td className="px-3 py-3 tabular-nums">
                  <Badge
                    variant={
                      row.status === 'calculated'
                        ? 'emerald'
                        : row.status === 'assumption'
                          ? 'amber'
                          : 'neutral'
                    }
                  >
                    {row.deltaLabel ?? '—'}
                  </Badge>
                </td>
                <td className="py-3 pl-3 text-[11.5px] leading-relaxed text-[var(--text-muted)]">
                  {row.note}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
