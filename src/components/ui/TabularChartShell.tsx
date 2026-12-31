import { useState, type ReactNode } from 'react';
import { BarChart3, Table2 } from 'lucide-react';
import { cn } from '@/utils';

interface TabularChartShellProps {
  chart: ReactNode;
  table: ReactNode;
  defaultView?: 'chart' | 'table';
  label: string;
}

/**
 * Provides an accessible chart / data-table toggle for every visualization.
 */
export function TabularChartShell({
  chart,
  table,
  defaultView = 'chart',
  label,
}: TabularChartShellProps) {
  const [view, setView] = useState<'chart' | 'table'>(defaultView);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="mb-2 flex justify-end">
        <div
          role="group"
          aria-label={`View mode for ${label}`}
          className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-0.5"
        >
          <button
            type="button"
            onClick={() => setView('chart')}
            aria-pressed={view === 'chart'}
            className={cn(
              'inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10.5px] font-medium transition-colors',
              view === 'chart'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
            )}
          >
            <BarChart3 className="h-3 w-3" aria-hidden="true" />
            Chart
          </button>
          <button
            type="button"
            onClick={() => setView('table')}
            aria-pressed={view === 'table'}
            className={cn(
              'inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10.5px] font-medium transition-colors',
              view === 'table'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
            )}
          >
            <Table2 className="h-3 w-3" aria-hidden="true" />
            Table
          </button>
        </div>
      </div>

      {view === 'chart' ? (
        <div className="min-h-0 flex-1">{chart}</div>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-[var(--border-subtle)]">
          {table}
        </div>
      )}
    </div>
  );
}
