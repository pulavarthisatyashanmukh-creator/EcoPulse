import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Database,
  FileText,
  LayoutDashboard,
  Lightbulb,
  SlidersHorizontal,
  Target,
  Wallet,
  X,
} from 'lucide-react';
import { EcoPulseLogo } from '@/components/ui';
import { NAVIGATION_MODULES, PROJECT_META } from '@/data';
import { useEcoPulseStore } from '@/store';
import type { ModuleId, NavigationModule } from '@/types';
import { cn } from '@/utils';

const ICON_MAP: Record<NavigationModule['iconName'], typeof LayoutDashboard> = {
  LayoutDashboard,
  Database,
  BarChart3,
  SlidersHorizontal,
  Target,
  Wallet,
  Lightbulb,
  FileText,
};

const NAV_GROUPS: Array<{ label: string; ids: ModuleId[] }> = [
  { label: 'MONITOR', ids: ['overview', 'campus-data', 'environmental-analytics'] },
  { label: 'PLAN', ids: ['scenario-simulator', 'carbon-target-planner', 'budget-optimizer'] },
  { label: 'ACT', ids: ['smart-recommendations', 'assumptions-reports'] },
];

export function Sidebar() {
  const activeModule = useEcoPulseStore((s) => s.activeModule);
  const setActiveModule = useEcoPulseStore((s) => s.setActiveModule);
  const sidebarCollapsed = useEcoPulseStore((s) => s.sidebarCollapsed);
  const toggleSidebarCollapsed = useEcoPulseStore((s) => s.toggleSidebarCollapsed);
  const mobileMenuOpen = useEcoPulseStore((s) => s.mobileMenuOpen);
  const setMobileMenuOpen = useEcoPulseStore((s) => s.setMobileMenuOpen);

  const navContent = (isMobileDrawer: boolean) => {
    const collapsed = isMobileDrawer ? false : sidebarCollapsed;

    return (
      <div className="flex h-full flex-col bg-[var(--bg-surface)]">
        {/* Brand header */}
        <div
          className={cn(
            'flex h-16 shrink-0 items-center border-b border-[var(--border-subtle)] px-4',
            collapsed ? 'justify-center px-2' : 'justify-between',
          )}
        >
          <EcoPulseLogo collapsed={collapsed} />
          {isMobileDrawer && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-subtle)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Grouped Navigation */}
        <nav
          aria-label="Primary dashboard navigation"
          className="flex-1 space-y-4 overflow-y-auto px-2.5 py-4"
        >
          {NAV_GROUPS.map((group) => {
            const mods = group.ids
              .map((id) => NAVIGATION_MODULES.find((m) => m.id === id))
              .filter((m): m is NavigationModule => Boolean(m));

            return (
              <div key={group.label}>
                {!collapsed && (
                  <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
                    {group.label}
                  </p>
                )}
                <ul className="space-y-0.5">
                  {mods.map((mod) => {
                    const Icon = ICON_MAP[mod.iconName];
                    const isActive = activeModule === mod.id;

                    return (
                      <li key={mod.id}>
                        <button
                          type="button"
                          onClick={() => setActiveModule(mod.id)}
                          aria-current={isActive ? 'page' : undefined}
                          title={collapsed ? mod.label : undefined}
                          className={cn(
                            'group relative flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition-colors',
                            collapsed ? 'justify-center' : '',
                            isActive
                              ? 'bg-emerald-50 text-eco-primary dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)]',
                          )}
                        >
                          {isActive && (
                            <span
                              className="absolute top-1.5 bottom-1.5 left-0 w-[3px] rounded-r-full bg-eco-primary dark:bg-eco-accent"
                              aria-hidden="true"
                            />
                          )}
                          <Icon
                            className={cn(
                              'h-[18px] w-[18px] shrink-0 transition-colors',
                              isActive
                                ? 'text-eco-primary dark:text-eco-accent'
                                : 'text-[var(--text-muted)] group-hover:text-[var(--text-primary)]',
                            )}
                            aria-hidden="true"
                          />
                          {!collapsed && (
                            <span className="min-w-0 flex-1 truncate">{mod.label}</span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        {/* Subtle Team Footer */}
        <div className="shrink-0 border-t border-[var(--border-subtle)] p-3">
          {!collapsed ? (
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/70 px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] font-bold text-[var(--text-primary)]">
                  {PROJECT_META.team}
                </span>
                <span className="rounded bg-eco-primary px-1.5 py-0.5 text-[9.5px] font-semibold text-white">
                  {PROJECT_META.teamId}
                </span>
              </div>
              <p className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">
                {PROJECT_META.event} • {PROJECT_META.institution}
              </p>
            </div>
          ) : (
            <div
              className="mx-auto flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[10px] font-bold text-eco-primary dark:text-eco-accent"
              title={`${PROJECT_META.team} (${PROJECT_META.teamId})`}
            >
              CC
            </div>
          )}

          {!isMobileDrawer && (
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1.5 text-[11.5px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)]"
            >
              {collapsed ? (
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              ) : (
                <>
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  <span>Collapse</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <aside
        className={cn(
          'hidden shrink-0 border-r border-[var(--border-subtle)] transition-[width] duration-200 lg:sticky lg:top-0 lg:block lg:h-screen',
          sidebarCollapsed ? 'w-[76px]' : 'w-[252px]',
        )}
      >
        {navContent(false)}
      </aside>

      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation drawer"
        >
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full w-[272px] max-w-[85vw] border-r border-[var(--border-subtle)] shadow-xl">
            {navContent(true)}
          </div>
        </div>
      )}
    </>
  );
}
