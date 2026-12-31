import { AlertTriangle, Info, Sparkles } from 'lucide-react';
import { Badge, type BadgeVariant } from './Badge';
import type { InsightItem } from '@/types';
import { cn } from '@/utils';

interface EnvironmentalInsightsPanelProps {
  insights: InsightItem[];
  className?: string;
}

const SEVERITY_META: Record<
  InsightItem['severity'],
  { icon: typeof Info; iconClass: string; badgeVariant: BadgeVariant }
> = {
  info: {
    icon: Info,
    iconClass: 'text-domain-transport bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-900',
    badgeVariant: 'blue',
  },
  opportunity: {
    icon: Sparkles,
    iconClass: 'text-domain-recycling bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-900',
    badgeVariant: 'emerald',
  },
  caution: {
    icon: AlertTriangle,
    iconClass: 'text-domain-electricity bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-900',
    badgeVariant: 'amber',
  },
};

export function EnvironmentalInsightsPanel({
  insights,
  className,
}: EnvironmentalInsightsPanelProps) {
  return (
    <section
      className={cn(
        'surface-card flex h-full flex-col rounded-xl p-4 sm:p-5',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-[15px] font-bold text-[var(--text-primary)]">
            Environmental Insights
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Data quality, methodology, and readiness notes
          </p>
        </div>
        <Badge variant="neutral">{insights.length} notes</Badge>
      </div>

      <ul className="mt-4 space-y-3">
        {insights.map((insight) => {
          const meta = SEVERITY_META[insight.severity];
          const Icon = meta.icon;
          return (
            <li
              key={insight.id}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/40 p-3 transition-colors hover:border-[var(--border-strong)]"
            >
              <div className="flex items-start gap-2.5">
                <div
                  className={cn(
                    'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border',
                    meta.iconClass,
                  )}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <p className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                      {insight.title}
                    </p>
                    <Badge variant={meta.badgeVariant}>{insight.tag}</Badge>
                  </div>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--text-muted)]">
                    {insight.summary}
                  </p>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
