import type { ReactNode } from 'react';
import { Badge } from './Badge';
import { EmptyState, ErrorState, LoadingState } from './StateViews';
import type { ViewState } from '@/types';
import { cn } from '@/utils';

interface ChartContainerProps {
  title: string;
  subtitle?: string;
  badgeText?: string;
  viewState?: ViewState;
  onRetry?: () => void;
  headerRight?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
  heightClassName?: string;
}

export function ChartContainer({
  title,
  subtitle,
  badgeText = 'Preview Data · Phase 1',
  viewState = 'ready',
  onRetry,
  headerRight,
  footer,
  children,
  className,
  heightClassName = 'h-[270px]',
}: ChartContainerProps) {
  return (
    <section
      className={cn(
        'surface-card flex flex-col rounded-xl p-4 sm:p-5',
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-[15px] font-bold text-[var(--text-primary)]">
              {title}
            </h3>
            {badgeText && <Badge variant="amber">{badgeText}</Badge>}
          </div>
          {subtitle && (
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
              {subtitle}
            </p>
          )}
        </div>
        {headerRight && <div className="shrink-0">{headerRight}</div>}
      </div>

      <div className={cn('mt-4 w-full min-w-0', viewState === 'ready' ? heightClassName : '')}>
        {viewState === 'loading' && (
          <LoadingState
            title="Rendering chart preview…"
            description="Validating responsive container dimensions."
          />
        )}
        {viewState === 'empty' && (
          <EmptyState
            title="No series available"
            description="Load campus activity CSV datasets in Phase 2 to render verified metrics."
          />
        )}
        {viewState === 'error' && (
          <ErrorState
            title="Chart preview failed"
            description="Simulated error state for Phase 1 UI verification."
            onAction={onRetry}
          />
        )}
        {viewState === 'ready' && children}
      </div>

      {footer && (
        <div className="mt-3 border-t border-[var(--border-subtle)] pt-3 text-[11.5px] text-[var(--text-muted)]">
          {footer}
        </div>
      )}
    </section>
  );
}
