import type { ReactNode } from 'react';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { DemoModeBar } from '@/components/ui';
import { PROJECT_META } from '@/data';
import { useEcoPulseStore } from '@/store';

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const demoModeOpen = useEcoPulseStore((s) => s.demoModeOpen);
  const setDemoModeOpen = useEcoPulseStore((s) => s.setDemoModeOpen);

  return (
    <div className="flex min-h-screen w-full bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-lg focus:bg-eco-primary focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Skip to main dashboard content
      </a>

      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <DemoModeBar open={demoModeOpen} onClose={() => setDemoModeOpen(false)} />

        <main
          id="main-content"
          className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 sm:py-6"
        >
          {children}
        </main>

        <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 px-4 py-3 text-[11.5px] text-[var(--text-muted)] sm:px-6">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
            <span>
              <strong className="font-semibold text-[var(--text-secondary)]">
                {PROJECT_META.name}
              </strong>{' '}
              — {PROJECT_META.tagline}
            </span>
            <span>
              Developed by {PROJECT_META.team} • {PROJECT_META.teamId} &nbsp;|&nbsp;{' '}
              {PROJECT_META.event} • {PROJECT_META.institution}
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}
