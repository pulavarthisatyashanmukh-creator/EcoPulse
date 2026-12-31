import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { Badge } from './Badge';
import type { QuantifiedFootprintSummary } from '@/calculations';

interface EnvironmentalCoveragePanelProps {
  snapshot: QuantifiedFootprintSummary;
  onOpenMethodology?: () => void;
}

export function EnvironmentalCoveragePanel({
  snapshot,
  onOpenMethodology,
}: EnvironmentalCoveragePanelProps) {
  const quantifiedCategoriesCount = snapshot.wasteIncluded ? 3 : 2;

  return (
    <section className="surface-card rounded-xl p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-[15px] font-bold text-[var(--text-primary)]">
              Environmental Accounting Coverage
            </h3>
            <Badge variant="blue">
              {quantifiedCategoriesCount} of 3 Activity Categories Quantified for CO2e
            </Badge>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
            A category count is displayed rather than a percentage of total campus emissions because missing waste emissions are unknown.
          </p>
        </div>

        {onOpenMethodology && (
          <button
            type="button"
            onClick={onOpenMethodology}
            className="text-xs font-semibold text-eco-primary hover:underline dark:text-eco-accent"
          >
            Detailed Methodology →
          </button>
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--text-primary)]">Electricity</span>
            <Badge variant="emerald">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              Quantified
            </Badge>
          </div>
          <p className="mt-2 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
            Daily kWh and occupancy across 8 buildings quantified using EF001 (grid CO2 factor treated as CO2e contribution).
          </p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--text-primary)]">Transportation</span>
            <Badge variant="blue">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              Quantified
            </Badge>
          </div>
          <p className="mt-2 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
            6 modes quantified via EF002–EF007. Motorised modes use lifecycle proxy factors; cycling/walking represent zero operational emissions only.
          </p>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 dark:border-amber-900 dark:bg-amber-950/30">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--text-primary)]">Waste & Recycling</span>
            <Badge variant="amber">
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              {snapshot.wasteIncluded ? 'Partially Quantified' : 'CO2e Unavailable'}
            </Badge>
          </div>
          <p className="mt-2 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
            Activity masses and weighted recycling rate are fully available. Non-organic CO2e factors (EF010–EF014) are NOT_ASSIGNED and baseline treatment splits are absent.
          </p>
        </div>
      </div>

      <div className="mt-4 flex items-start gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/60 p-3 text-[11.5px] text-[var(--text-secondary)]">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
        <span>
          <strong>Recommended steps to improve coverage:</strong> Collect verified electricity billing tariffs, actual college bus fuel records, organic composting vs. landfill mass logs, and region-specific lifecycle factors for Paper, Plastic, Glass, Metal, and Mixed waste.
        </span>
      </div>
    </section>
  );
}
