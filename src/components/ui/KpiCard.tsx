import { Calculator, Clock, HelpCircle } from 'lucide-react';
import { Badge, type BadgeVariant } from './Badge';
import { useEcoPulseStore } from '@/store';
import type { DomainCategory, KpiCardItem } from '@/types';
import { cn } from '@/utils';
import {
  Activity,
  Award,
  Bus,
  Leaf,
  Recycle,
  Users,
  Zap,
} from 'lucide-react';

interface KpiCardProps {
  item: KpiCardItem;
  isLoading?: boolean;
  className?: string;
}

const DOMAIN_META: Record<
  DomainCategory,
  {
    accentBar: string;
    iconBg: string;
    iconColor: string;
    badgeVariant: BadgeVariant;
  }
> = {
  electricity: {
    accentBar: 'bg-domain-electricity',
    iconBg: 'bg-amber-50 dark:bg-amber-950/50',
    iconColor: 'text-domain-electricity',
    badgeVariant: 'amber',
  },
  transportation: {
    accentBar: 'bg-domain-transport',
    iconBg: 'bg-blue-50 dark:bg-blue-950/50',
    iconColor: 'text-domain-transport',
    badgeVariant: 'blue',
  },
  recycling: {
    accentBar: 'bg-domain-recycling',
    iconBg: 'bg-emerald-50 dark:bg-emerald-950/50',
    iconColor: 'text-domain-recycling',
    badgeVariant: 'emerald',
  },
  overall: {
    accentBar: 'bg-eco-primary dark:bg-eco-accent',
    iconBg: 'bg-emerald-50/80 dark:bg-emerald-950/40',
    iconColor: 'text-eco-primary dark:text-eco-accent',
    badgeVariant: 'neutral',
  },
};

function renderKpiIcon(id: string, domain: DomainCategory) {
  const cls = 'h-[18px] w-[18px]';
  if (id === 'projected-savings') return <Leaf className={cls} aria-hidden="true" />;
  if (id === 'cost-efficiency') return <Calculator className={cls} aria-hidden="true" />;
  if (id === 'per-student-impact') return <Users className={cls} aria-hidden="true" />;
  if (id === 'campus-ecoscore') return <Award className={cls} aria-hidden="true" />;
  if (domain === 'electricity') return <Zap className={cls} aria-hidden="true" />;
  if (domain === 'transportation') return <Bus className={cls} aria-hidden="true" />;
  if (domain === 'recycling') return <Recycle className={cls} aria-hidden="true" />;
  return <Activity className={cls} aria-hidden="true" />;
}

export function KpiCard({ item, isLoading = false, className }: KpiCardProps) {
  const openDrawer = useEcoPulseStore((s) => s.setActiveCalculationDrawerKpiId);
  const meta = DOMAIN_META[item.domain];

  if (isLoading) {
    return (
      <div
        className={cn(
          'surface-card relative overflow-hidden rounded-xl p-4 sm:p-5',
          className,
        )}
        aria-busy="true"
        aria-label={`Loading ${item.label}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="h-3.5 w-28 animate-pulse rounded bg-[var(--border-subtle)]" />
          <div className="h-9 w-9 animate-pulse rounded-lg bg-[var(--border-subtle)]" />
        </div>
        <div className="mt-4 h-7 w-24 animate-pulse rounded bg-[var(--border-subtle)]" />
        <div className="mt-3 h-3 w-full animate-pulse rounded bg-[var(--border-subtle)]" />
      </div>
    );
  }

  return (
    <article
      className={cn(
        'surface-card surface-card-interactive relative flex h-full flex-col justify-between overflow-hidden rounded-xl p-4 sm:p-5',
        className,
      )}
    >
      <div
        className={cn('absolute top-0 right-0 left-0 h-[3px]', meta.accentBar)}
        aria-hidden="true"
      />

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold tracking-wide text-[var(--text-secondary)]">
            {item.label}
          </p>

          <div className="mt-2 flex flex-wrap items-baseline gap-1.5">
            <span
              className={cn(
                'font-display text-2xl font-bold tracking-tight tabular-nums',
                item.status === 'pending'
                  ? 'text-[var(--text-muted)]'
                  : 'text-[var(--text-primary)]',
              )}
            >
              {item.value}
            </span>
            {item.unit && (
              <span className="text-xs font-medium text-[var(--text-muted)]">
                {item.unit}
              </span>
            )}
          </div>
        </div>

        <div
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)]',
            meta.iconBg,
            meta.iconColor,
          )}
        >
          {renderKpiIcon(item.id, item.domain)}
        </div>
      </div>

      <p className="mt-3 text-[12px] leading-relaxed text-[var(--text-muted)]">
        {item.subtitle}
      </p>

      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
        <Badge variant={meta.badgeVariant}>
          {item.status === 'pending' && <Clock className="h-3 w-3" aria-hidden="true" />}
          {item.badgeText ?? (item.status === 'pending' ? 'Pending' : 'Calculated')}
        </Badge>

        <button
          type="button"
          onClick={() => openDrawer(item.id)}
          aria-label={`View calculation for ${item.label}`}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-eco-primary transition-colors hover:bg-emerald-50 dark:text-eco-accent dark:hover:bg-emerald-950/50"
        >
          <HelpCircle className="h-3 w-3" aria-hidden="true" />
          View Calculation
        </button>
      </div>
    </article>
  );
}
