import type { ModuleId, ScenarioInputs } from '@/types';
import { DEFAULT_SCENARIO_INPUTS } from '@/calculations';
import type { BudgetOptimizationObjective } from '@/optimization';

export interface DemoPreset {
  id: string;
  stepNumber: number;
  title: string;
  description: string;
  targetModule: ModuleId;
  scenarioInputs?: Partial<ScenarioInputs>;
  targetReductionPct?: number;
  budgetInr?: number;
  budgetObjective?: BudgetOptimizationObjective;
}

/**
 * Isolated competition live-demo presets.
 * Never modifies original datasets, saved scenarios, or user progress.
 */
export const COMPETITION_DEMO_PRESETS: readonly DemoPreset[] = [
  {
    id: 'demo-1-baseline',
    stepNumber: 1,
    title: 'Baseline',
    description: 'Original 2027 campus synthetic dataset (1,336.01 tCO2e quantified).',
    targetModule: 'overview',
    scenarioInputs: { ...DEFAULT_SCENARIO_INPUTS },
    targetReductionPct: 30,
    budgetInr: 200000,
    budgetObjective: 'max-carbon',
  },
  {
    id: 'demo-2-what-if',
    stepNumber: 2,
    title: 'What-If Scenario',
    description: '20% electricity cut, 30% private→bicycle shift, +20 pp recycling (18.19% avoided).',
    targetModule: 'scenario-simulator',
    scenarioInputs: {
      ...DEFAULT_SCENARIO_INPUTS,
      electricityReductionPct: 20,
      greenCommutingShiftPct: 30,
      recyclingIncreasePct: 20,
      commuteShiftSource: 'both',
      commuteShiftTarget: 'M05',
    },
  },
  {
    id: 'demo-3-target-30',
    stepNumber: 3,
    title: '30% Reverse Target',
    description: 'Reverse-solve lowest modeled effort combinations for a 30% reduction.',
    targetModule: 'carbon-target-planner',
    targetReductionPct: 30,
  },
  {
    id: 'demo-4-target-60',
    stepNumber: 4,
    title: '60% Impossible Target',
    description: 'Shows honest infeasibility detection, remaining gap, and constraint relaxations.',
    targetModule: 'carbon-target-planner',
    targetReductionPct: 60,
  },
  {
    id: 'demo-5-budget-200k',
    stepNumber: 5,
    title: 'INR 2L Budget Optimizer',
    description: 'Exact 16,384-subset optimization maximizing carbon savings within INR 2,00,000.',
    targetModule: 'budget-optimizer',
    budgetInr: 200000,
    budgetObjective: 'max-carbon',
  },
  {
    id: 'demo-6-target-gap',
    stepNumber: 6,
    title: '30% Target Gap',
    description: 'Shows Phase 6 (43.39% activity max) vs. Phase 7 (17.71% catalog max) gap.',
    targetModule: 'smart-recommendations',
    targetReductionPct: 30,
  },
  {
    id: 'demo-7-final-report',
    stepNumber: 7,
    title: 'Final Action Report',
    description: 'Review recommendations, methodology, and export the executive PDF summary.',
    targetModule: 'assumptions-reports',
    targetReductionPct: 30,
  },
];
