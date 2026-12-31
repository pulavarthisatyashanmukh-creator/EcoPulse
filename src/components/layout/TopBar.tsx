import { Download, FlaskConical, Menu, Moon, Play, Sun } from 'lucide-react';
import { Badge } from '@/components/ui';
import { NAVIGATION_MODULES, YEAR_OPTIONS } from '@/data';
import { useEcoPulseStore } from '@/store';

export function TopBar() {
  const activeModule = useEcoPulseStore((s) => s.activeModule);
  const setMobileMenuOpen = useEcoPulseStore((s) => s.setMobileMenuOpen);
  const theme = useEcoPulseStore((s) => s.theme);
  const toggleTheme = useEcoPulseStore((s) => s.toggleTheme);
  const campusDisplayName = useEcoPulseStore((s) => s.campusDisplayName);
  const selectedYear = useEcoPulseStore((s) => s.selectedYear);
  const setSelectedYear = useEcoPulseStore((s) => s.setSelectedYear);
  const demoModeOpen = useEcoPulseStore((s) => s.demoModeOpen);
  const setDemoModeOpen = useEcoPulseStore((s) => s.setDemoModeOpen);
  const setExportModalOpen = useEcoPulseStore((s) => s.setExportModalOpen);
  const loadPhase = useEcoPulseStore((s) => s.loadPhase);

  const currentModule =
    NAVIGATION_MODULES.find((m) => m.id === activeModule) ?? NAVIGATION_MODULES[0];

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-sm">
      <div className="flex min-h-16 flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] lg:hidden"
          >
            <Menu className="h-4.5 w-4.5" aria-hidden="true" />
          </button>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate font-display text-[17px] font-bold text-[var(--text-primary)] sm:text-[19px]">
                {currentModule.label}
              </h1>
              <Badge variant="amber">
                <FlaskConical className="h-3 w-3" aria-hidden="true" />
                Synthetic Data
              </Badge>
            </div>
            <p className="hidden truncate text-[11.5px] text-[var(--text-muted)] md:block">
              {currentModule.description}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden items-center gap-2 sm:flex">
            <span
              className="inline-flex h-9 items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/70 px-3 text-xs font-medium text-[var(--text-primary)]"
              title="Only one synthetic demonstration campus is included in the 2027 dataset."
            >
              {campusDisplayName}
            </span>

            <label htmlFor="year-selector" className="sr-only">
              Reporting year
            </label>
            <select
              id="year-selector"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] tabular-nums hover:border-[var(--border-strong)]"
            >
              {YEAR_OPTIONS.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            title={theme === 'light' ? 'Dark mode' : 'Light mode'}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)]"
          >
            {theme === 'light' ? (
              <Moon className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Sun className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setDemoModeOpen(!demoModeOpen)}
            aria-pressed={demoModeOpen}
            title="Launch guided competition demo walkthrough (restores prior state on exit)"
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
              demoModeOpen
                ? 'border-eco-primary bg-emerald-50 text-eco-primary dark:border-eco-accent dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Demo Mode</span>
          </button>

          <button
            type="button"
            onClick={() => setExportModalOpen(true)}
            disabled={loadPhase !== 'ready'}
            title="Preview and export Executive Summary or Complete Sustainability Audit PDF report"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-eco-primary px-3 text-xs font-semibold text-white transition-colors hover:bg-eco-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Export Report</span>
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] px-4 py-2 text-[11px] sm:hidden">
        <span className="font-medium text-[var(--text-secondary)]">
          {campusDisplayName}
        </span>
        <span className="rounded bg-[var(--bg-surface-subtle)] px-2 py-0.5 font-semibold text-[var(--text-primary)] tabular-nums">
          {selectedYear}
        </span>
      </div>
    </header>
  );
}
