import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import App from '@/App';
import { DEFAULT_SCENARIO_INPUTS } from '@/calculations';
import { NAVIGATION_MODULES } from '@/data';
import { buildDatasetBundleFromRawCsv } from '@/services';
import { useEcoPulseStore } from '@/store';

const DATASETS_DIR = path.resolve(import.meta.dirname, '../../datasets');

const testBundle = buildDatasetBundleFromRawCsv({
  electricityCsv: fs.readFileSync(
    path.join(DATASETS_DIR, 'campus_electricity_2027.csv'),
    'utf8',
  ),
  transportationCsv: fs.readFileSync(
    path.join(DATASETS_DIR, 'campus_transportation_2027.csv'),
    'utf8',
  ),
  wasteCsv: fs.readFileSync(
    path.join(DATASETS_DIR, 'campus_waste_recycling_2027.csv'),
    'utf8',
  ),
  emissionFactorsCsv: fs.readFileSync(
    path.join(DATASETS_DIR, 'campus_emission_factors_assumptions.csv'),
    'utf8',
  ),
});

describe('EcoPulse Phase 2 UI Integration', () => {
  beforeEach(() => {
    useEcoPulseStore.setState({
      activeModule: 'overview',
      sidebarCollapsed: false,
      mobileMenuOpen: false,
      theme: 'light',
      loadPhase: 'ready',
      loadError: null,
      bundle: testBundle,
      scenarioInputs: {
        ...DEFAULT_SCENARIO_INPUTS,
        electricityTargetBuildingIds: [],
        customTargetMix: { ...DEFAULT_SCENARIO_INPUTS.customTargetMix },
        organicDiversion: { ...DEFAULT_SCENARIO_INPUTS.organicDiversion },
      },
      savedScenarios: [],
      activePresetId: 'baseline',
    });
  });

  it('defines all eight required navigation modules', () => {
    expect(NAVIGATION_MODULES).toHaveLength(8);
  });

  it('renders live calculated 2027 KPIs and Synthetic Data badge on Overview', async () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Overview', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('Synthetic Data')).toBeInTheDocument();
    expect((await screen.findAllByText('46.42%', {}, { timeout: 5000 })).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('668.01')).toBeInTheDocument();
    expect(screen.getAllByText(/Waste emissions are not quantified/i).length).toBeGreaterThanOrEqual(1);
  });

  it('updates live Scenario Simulator savings when sliders change', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Scenario Simulator/i }));
    const electricitySlider = await screen.findByLabelText('Electricity Reduction', {}, { timeout: 5000 });
    fireEvent.change(electricitySlider, { target: { value: '10' } });
    expect(useEcoPulseStore.getState().scenarioInputs.electricityReductionPct).toBe(10);
    expect(await screen.findByText(/1,38,652 kWh/i, {}, { timeout: 5000 })).toBeInTheDocument();
  });

  it('toggles dark mode class on document root', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Switch to dark mode/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('switches Environmental Analytics tabs cleanly and opens KPI explanations', async () => {
    render(<App />);
    const explainBtn = await screen.findByRole(
      'button',
      { name: /View calculation for Recycling Rate/i },
      { timeout: 5000 },
    );
    fireEvent.click(explainBtn);
    expect(await screen.findByText(/Explainable Calculation Explorer/i, {}, { timeout: 5000 })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });

    fireEvent.click(screen.getByRole('button', { name: /Environmental Analytics/i }));
    expect(await screen.findByRole('tab', { name: /Electricity/i }, { timeout: 5000 })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Transportation/i }));
    expect(await screen.findByText(/Six-Mode Passenger-km Distribution/i, {}, { timeout: 5000 })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Waste & Recycling/i }));
    expect(await screen.findByText(/Waste Category Recycling Heatmap/i, {}, { timeout: 5000 })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Hotspots/i }));
    expect(await screen.findByText(/Ranked Sustainability Hotspots/i, {}, { timeout: 5000 })).toBeInTheDocument();
  });
});
