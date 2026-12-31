import { AlertCircle, Inbox, Loader2, RefreshCw } from 'lucide-react';
import { cn } from '@/utils';

interface StateViewProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export function LoadingState({
  title = 'Loading sustainability module…',
  description = 'Preparing layout containers and synthetic dataset schema.',
  className,
}: Partial<StateViewProps>) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface-subtle)]/50 px-6 py-12 text-center',
        className,
      )}
    >
      <Loader2 className="h-7 w-7 animate-spin text-eco-accent" aria-hidden="true" />
      <p className="mt-3 text-sm font-semibold text-[var(--text-primary)]">{title}</p>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-[var(--text-muted)]">
        {description}
      </p>
      <div className="mt-5 grid w-full max-w-md grid-cols-3 gap-2">
        <div className="h-2.5 animate-pulse rounded-full bg-[var(--border-subtle)]" />
        <div className="h-2.5 animate-pulse rounded-full bg-[var(--border-subtle)]" />
        <div className="h-2.5 animate-pulse rounded-full bg-[var(--border-subtle)]" />
      </div>
    </div>
  );
}

export function EmptyState({
  title = 'No dataset records loaded',
  description = 'Upload a campus CSV dataset or connect the Phase 2 bundled synthetic dataset loader to populate this view.',
  actionLabel,
  onAction,
  className,
}: Partial<StateViewProps>) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface-subtle)]/40 px-6 py-12 text-center',
        className,
      )}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]">
        <Inbox className="h-5 w-5" aria-hidden="true" />
      </div>
      <p className="mt-3 text-sm font-semibold text-[var(--text-primary)]">{title}</p>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-[var(--text-muted)]">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-eco-primary px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-eco-primary-hover"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to display module data',
  description = 'A simulated Phase 1 error state is active to verify graceful fallback handling across dashboard widgets.',
  actionLabel = 'Retry view',
  onAction,
  className,
}: Partial<StateViewProps>) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50/60 px-6 py-12 text-center dark:border-rose-900/60 dark:bg-rose-950/30',
        className,
      )}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-full border border-rose-200 bg-white text-rose-600 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
      </div>
      <p className="mt-3 text-sm font-semibold text-rose-900 dark:text-rose-100">{title}</p>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-rose-700 dark:text-rose-300">
        {description}
      </p>
      {onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3.5 py-2 text-xs font-medium text-rose-800 transition-colors hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200 dark:hover:bg-rose-900/60"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          {actionLabel}
        </button>
      )}
    </div>
  );
}
