import { Suspense, lazy, useEffect, useMemo } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'motion/react';
import {
  AppShell,
  CalculationExplorerDrawer,
  ExportReportModal,
  LoadingState,
} from '@/components';
import { DEFAULT_INTERVENTION_CATALOG, type InterventionDefinition } from '@/data/interventionAssumptions';
import { useCampusAnalytics, useThemeSync } from '@/hooks';
import { runBudgetOptimization, runTargetOptimization } from '@/optimization';
import { computeTargetGapAnalysis, generateSmartRecommendations } from '@/recommendations';
import type { ReportSnapshotPayload } from '@/services/reportService';
import { useEcoPulseStore } from '@/store';
import type { ModuleId } from '@/types';

// Route-level lazy loading to reduce initial startup bundle size
const OverviewPage = lazy(() =>
  import('@/pages/OverviewPage').then((m) => ({ default: m.OverviewPage })),
);
const CampusDataPage = lazy(() =>
  import('@/pages/CampusDataPage').then((m) => ({ default: m.CampusDataPage })),
);
const EnvironmentalAnalyticsPage = lazy(() =>
  import('@/pages/EnvironmentalAnalyticsPage').then((m) => ({
    default: m.EnvironmentalAnalyticsPage,
  })),
);
const ScenarioSimulatorPage = lazy(() =>
  import('@/pages/ScenarioSimulatorPage').then((m) => ({
    default: m.ScenarioSimulatorPage,
  })),
);
const CarbonTargetPlannerPage = lazy(() =>
  import('@/pages/CarbonTargetPlannerPage').then((m) => ({
    default: m.CarbonTargetPlannerPage,
  })),
);
const BudgetOptimizerPage = lazy(() =>
  import('@/pages/BudgetOptimizerPage').then((m) => ({
    default: m.BudgetOptimizerPage,
  })),
);
const SmartRecommendationsPage = lazy(() =>
  import('@/pages/SmartRecommendationsPage').then((m) => ({
    default: m.SmartRecommendationsPage,
  })),
);
const AssumptionsReportsPage = lazy(() =>
  import('@/pages/AssumptionsReportsPage').then((m) => ({
    default: m.AssumptionsReportsPage,
  })),
);

function renderActiveModule(moduleId: ModuleId) {
  switch (moduleId) {
    case 'overview':
      return <OverviewPage />;
    case 'campus-data':
      return <CampusDataPage />;
    case 'environmental-analytics':
      return <EnvironmentalAnalyticsPage />;
    case 'scenario-simulator':
      return <ScenarioSimulatorPage />;
    case 'carbon-target-planner':
      return <CarbonTargetPlannerPage />;
    case 'budget-optimizer':
      return <BudgetOptimizerPage />;
    case 'smart-recommendations':
      return <SmartRecommendationsPage />;
    case 'assumptions-reports':
      return <AssumptionsReportsPage />;
  }
}

export function App() {
  useThemeSync();
  const activeModule = useEcoPulseStore((s) => s.activeModule);
  const ensureDataLoaded = useEcoPulseStore((s) => s.ensureDataLoaded);
  const closeDrawer = useEcoPulseStore((s) => s.setActiveCalculationDrawerKpiId);
  const exportModalOpen = useEcoPulseStore((s) => s.exportModalOpen);
  const setExportModalOpen = useEcoPulseStore((s) => s.setExportModalOpen);
  const bundle = useEcoPulseStore((s) => s.bundle);
  const campusDisplayName = useEcoPulseStore((s) => s.campusDisplayName);
  const datasetVersion = useEcoPulseStore((s) => s.datasetVersion);
  const datasetSources = useEcoPulseStore((s) => s.datasetSources);
  const factorOverrides = useEcoPulseStore((s) => s.factorOverrides);
  const tariffInrPerKwh = useEcoPulseStore((s) => s.electricityTariffInrPerKwh);
  const targetReductionPct = useEcoPulseStore((s) => s.targetReductionPct);
  const planningConstraints = useEcoPulseStore((s) => s.planningConstraints);
  const availableBudgetInr = useEcoPulseStore((s) => s.availableBudgetInr);
  const budgetObjective = useEcoPulseStore((s) => s.budgetObjective);
  const budgetConstraints = useEcoPulseStore((s) => s.budgetConstraints);
  const interventionOverrides = useEcoPulseStore((s) => s.interventionOverrides);
  const priorityWeights = useEcoPulseStore((s) => s.priorityWeights);
  const trackedActions = useEcoPulseStore((s) => s.trackedActions);
  const { activeTrace, snapshot, scenario, registry } = useCampusAnalytics();

  useEffect(() => {
    void ensureDataLoaded();
  }, [ensureDataLoaded]);

  // Compute full PDF snapshot lazily only when Export modal is open
  const reportPayload = useMemo<ReportSnapshotPayload | null>(() => {
    if (!exportModalOpen || !bundle || !snapshot || !scenario || !registry) {
      return null;
    }
    const effectiveCatalog: InterventionDefinition[] = DEFAULT_INTERVENTION_CATALOG.map(
      (item) => {
        const ov = interventionOverrides[item.id];
        return ov ? { ...item, ...ov, assumptionStatus: 'USER_OVERRIDE' } : item;
      },
    );
    const targetResult = runTargetOptimization(
      snapshot,
      registry,
      targetReductionPct,
      planningConstraints,
      tariffInrPerKwh,
      datasetVersion,
    );
    const budgetResult = runBudgetOptimization({
      snapshot,
      registry,
      catalog: effectiveCatalog,
      availableBudgetInr,
      objective: budgetObjective,
      constraints: budgetConstraints,
      tariffInrPerKwh,
      targetReductionPct,
    });
    const gapAnalysis = computeTargetGapAnalysis({
      reportingPeriod: snapshot.periodLabel,
      desiredTargetPct: targetReductionPct,
      targetResult,
      budgetResult,
    });
    const recommendations = generateSmartRecommendations({
      snapshot,
      registry,
      qualityReport: bundle.qualityReport,
      catalog: effectiveCatalog,
      tariffInrPerKwh,
      targetReductionPct,
      datasetVersion,
      priorityWeights,
    });

    return {
      campusName: campusDisplayName,
      reportingPeriod: snapshot.periodLabel,
      generatedAt: new Date().toISOString(),
      tariffInrPerKwh,
      snapshot,
      scenario,
      targetResult,
      budgetResult,
      gapAnalysis,
      recommendations,
      trackedActions,
      registry,
      hasCustomDatasets: Object.values(datasetSources).some((src) => src === 'custom'),
      hasUserOverrides:
        Object.keys(factorOverrides).length > 0 ||
        Object.keys(interventionOverrides).length > 0,
    };
  }, [
    exportModalOpen,
    bundle,
    snapshot,
    scenario,
    registry,
    campusDisplayName,
    datasetVersion,
    datasetSources,
    factorOverrides,
    tariffInrPerKwh,
    targetReductionPct,
    planningConstraints,
    availableBudgetInr,
    budgetObjective,
    budgetConstraints,
    interventionOverrides,
    priorityWeights,
    trackedActions,
  ]);

  return (
    <MotionConfig reducedMotion="user">
      <AppShell>
        <AnimatePresence mode="wait">
          <motion.div
            key={activeModule}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
          >
            <Suspense
              fallback={
                <section className="surface-card rounded-xl p-6">
                  <LoadingState title="Loading module…" />
                </section>
              }
            >
              {renderActiveModule(activeModule)}
            </Suspense>
          </motion.div>
        </AnimatePresence>
      </AppShell>

      <CalculationExplorerDrawer
        trace={activeTrace}
        onClose={() => closeDrawer(null)}
      />

      <ExportReportModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        payload={reportPayload}
      />
    </MotionConfig>
  );
}

export default App;
