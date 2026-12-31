import type { CampusOption, NavigationModule } from '@/types';

export const PROJECT_META = {
  name: 'EcoPulse',
  fullTitle: 'Campus Sustainability Intelligence & Decision Support System',
  tagline: 'Measure Today. Simulate Tomorrow. Sustain the Future.',
  event: 'SPIRIT 2027 – VIBE CODING',
  institution: 'ANITS CSD',
  team: 'Ctrl Crafters',
  teamId: 'VC005',
  problemId: 'PS062',
  problemTitle: 'Campus Sustainability Analyzer',
  domain: 'Environment and Sustainability',
  deliverable: 'Dynamic Dashboard Development',
  currentPhase: 'Phase 9 — Final Competition Submission',
} as const;

export const NAVIGATION_MODULES: NavigationModule[] = [
  {
    id: 'overview',
    label: 'Overview',
    shortLabel: 'Overview',
    description:
      'Live 2027 quantified footprint KPIs, EcoScore, data coverage, and scenario preview.',
    phase: 'Phase 2',
    iconName: 'LayoutDashboard',
  },
  {
    id: 'campus-data',
    label: 'Campus Data',
    shortLabel: 'Campus Data',
    description:
      'Loaded 2027 synthetic CSV inventory, validation diagnostics, and data quality report.',
    phase: 'Phase 2',
    iconName: 'Database',
  },
  {
    id: 'environmental-analytics',
    label: 'Environmental Analytics',
    shortLabel: 'Analytics',
    description:
      'Filtered electricity, transportation, and waste analytics with hotspot detection.',
    phase: 'Phase 2',
    iconName: 'BarChart3',
  },
  {
    id: 'scenario-simulator',
    label: 'Scenario Simulator',
    shortLabel: 'Simulator',
    description:
      'Interactive reduction levers connected to live baseline-vs-proposed calculations.',
    phase: 'Phase 2',
    iconName: 'SlidersHorizontal',
  },
  {
    id: 'carbon-target-planner',
    label: 'Carbon Target Planner',
    shortLabel: 'Target Planner',
    description:
      'Reverse-solve required operational changes to achieve a target campus CO2e reduction.',
    phase: 'Phase 3',
    iconName: 'Target',
  },
  {
    id: 'budget-optimizer',
    label: 'Budget Optimizer',
    shortLabel: 'Optimizer',
    description:
      'Allocate sustainability budget across interventions for maximum verified abatement.',
    phase: 'Phase 3',
    iconName: 'Wallet',
  },
  {
    id: 'smart-recommendations',
    label: 'Smart Recommendations',
    shortLabel: 'Roadmap',
    description:
      'Prioritized campus sustainability action roadmap with effort, impact, and timelines.',
    phase: 'Phase 3',
    iconName: 'Lightbulb',
  },
  {
    id: 'assumptions-reports',
    label: 'Assumptions & Reports',
    shortLabel: 'Assumptions',
    description:
      'Dataset-loaded emission factors, organic treatment assumptions, methodology limits, and PDF export.',
    phase: 'Phase 4',
    iconName: 'FileText',
  },
];

export const CAMPUS_OPTIONS: CampusOption[] = [
  {
    id: 'demo-campus-2027',
    name: 'Demo Campus — 2027',
    location: 'Synthetic Demonstration Dataset',
    isDefault: true,
    available: true,
  },
];

export const YEAR_OPTIONS = [2027] as const;

export const MONTH_OPTIONS = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
] as const;
