import { ArrowUpRight, Flame } from 'lucide-react';
import { Badge } from './Badge';
import type { DomainCategory, HotspotItem } from '@/types';
import { formatNumber, formatPercent } from '@/utils';

interface HotspotTablePanelProps {
  hotspots: HotspotItem[];
  onNavigateDomain?: (domain: DomainCategory) => void;
}

export function HotspotTablePanel({
  hotspots,
  onNavigateDomain,
}: HotspotTablePanelProps) {
  return (
    <section className="surface-card overflow-hidden rounded-xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-4">
        <div className="flex items-center gap-2">
          <Flame className="h-4.5 w-4.5 text-domain-electricity" aria-hidden="true" />
          <div>
            <h3 className="font-display text-[15px] font-bold text-[var(--text-primary)]">
              Ranked Sustainability Hotspots
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Dataset-driven findings with normalization caveats and recommended next actions.
            </p>
          </div>
        </div>
        <Badge variant="neutral">{hotspots.length} ranked observations</Badge>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/70 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <th className="px-4 py-3">#</th>
              <th className="px-4 py-3">Observation & Why It Matters</th>
              <th className="px-4 py-3">Domain</th>
              <th className="px-4 py-3">Measured Value</th>
              <th className="px-4 py-3">Share</th>
              <th className="px-4 py-3">Recommended Next Action</th>
              <th className="px-4 py-3 text-right">Explore</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {hotspots.map((h, idx) => (
              <tr key={h.id} className="align-top hover:bg-[var(--bg-surface-subtle)]/30">
                <td className="px-4 py-3 font-mono text-[11px] font-semibold text-[var(--text-muted)]">
                  {idx + 1}
                </td>
                <td className="max-w-[280px] px-4 py-3">
                  <div className="font-semibold text-[var(--text-primary)]">{h.title}</div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                    {h.supportingEvidence}
                  </p>
                  <p className="mt-1 text-[10.5px] text-[var(--text-muted)]">
                    <em>{h.calculationMethodology}</em>
                  </p>
                </td>
                <td className="px-4 py-3">
                  <Badge
                    variant={
                      h.domain === 'electricity'
                        ? 'amber'
                        : h.domain === 'transportation'
                          ? 'blue'
                          : 'emerald'
                    }
                  >
                    {h.domain}
                  </Badge>
                </td>
                <td className="px-4 py-3 font-semibold text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                  {h.measuredValue !== null ? formatNumber(h.measuredValue, 2) : 'N/A'}{' '}
                  <span className="font-normal text-[var(--text-muted)]">{h.measurementUnit}</span>
                </td>
                <td className="px-4 py-3 tabular-nums text-[var(--text-secondary)]">
                  {h.contributionPct !== null ? formatPercent(h.contributionPct, 1) : '—'}
                </td>
                <td className="max-w-[240px] px-4 py-3 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  {h.recommendedInvestigation}
                </td>
                <td className="px-4 py-3 text-right">
                  {onNavigateDomain && (
                    <button
                      type="button"
                      onClick={() => onNavigateDomain(h.domain)}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-eco-primary transition-colors hover:bg-[var(--bg-surface-subtle)] dark:text-eco-accent"
                    >
                      View
                      <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
