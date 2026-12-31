import { useState } from 'react';
import { ChevronLeft, ChevronRight, Play, RotateCcw, X } from 'lucide-react';
import { Badge } from './Badge';
import { COMPETITION_DEMO_PRESETS, type DemoPreset } from '@/data/demoPresets';
import { useEcoPulseStore } from '@/store';
import type { ModuleId, ScenarioInputs } from '@/types';
import type { BudgetOptimizationObjective } from '@/optimization';

interface PriorUserSnapshot {
  activeModule: ModuleId;
  scenarioInputs: ScenarioInputs;
  targetReductionPct: number;
  availableBudgetInr: number;
  budgetObjective: BudgetOptimizationObjective;
}

export function DemoModeBar({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [stepIdx, setStepIdx] = useState(0);
  const [backup, setBackup] = useState<PriorUserSnapshot | null>(null);

  const setActiveModule = useEcoPulseStore((s) => s.setActiveModule);
  const updateScenarioInput = useEcoPulseStore((s) => s.updateScenarioInput);
  const setTargetReductionPct = useEcoPulseStore((s) => s.setTargetReductionPct);
  const setAvailableBudgetInr = useEcoPulseStore((s) => s.setAvailableBudgetInr);
  const setBudgetObjective = useEcoPulseStore((s) => s.setBudgetObjective);

  if (!open) return null;

  const ensureBackup = () => {
    if (backup) return;
    const s = useEcoPulseStore.getState();
    setBackup({
      activeModule: s.activeModule,
      scenarioInputs: {
        ...s.scenarioInputs,
        electricityTargetBuildingIds: [...s.scenarioInputs.electricityTargetBuildingIds],
        customTargetMix: { ...s.scenarioInputs.customTargetMix },
        organicDiversion: { ...s.scenarioInputs.organicDiversion },
      },
      targetReductionPct: s.targetReductionPct,
      availableBudgetInr: s.availableBudgetInr,
      budgetObjective: s.budgetObjective,
    });
  };

  const applyPreset = (preset: DemoPreset, idx: number) => {
    ensureBackup();
    setStepIdx(idx);
    if (preset.scenarioInputs) {
      for (const [k, v] of Object.entries(preset.scenarioInputs)) {
        updateScenarioInput(k as keyof ScenarioInputs, v as never);
      }
    }
    if (preset.targetReductionPct !== undefined) {
      setTargetReductionPct(preset.targetReductionPct);
    }
    if (preset.budgetInr !== undefined) {
      setAvailableBudgetInr(preset.budgetInr);
    }
    if (preset.budgetObjective !== undefined) {
      setBudgetObjective(preset.budgetObjective);
    }
    setActiveModule(preset.targetModule);
  };

  const handleExit = () => {
    if (backup) {
      setActiveModule(backup.activeModule);
      for (const [k, v] of Object.entries(backup.scenarioInputs)) {
        updateScenarioInput(k as keyof ScenarioInputs, v as never);
      }
      setTargetReductionPct(backup.targetReductionPct);
      setAvailableBudgetInr(backup.availableBudgetInr);
      setBudgetObjective(backup.budgetObjective);
      setBackup(null);
    }
    onClose();
  };

  const active = COMPETITION_DEMO_PRESETS[stepIdx];

  return (
    <div className="border-b border-emerald-200 bg-emerald-50/90 px-4 py-2.5 text-xs dark:border-emerald-800 dark:bg-emerald-950/70 sm:px-6">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="emerald">
            <Play className="h-3 w-3" aria-hidden="true" />
            Demo {active.stepNumber}/{COMPETITION_DEMO_PRESETS.length}
          </Badge>
          <span className="font-bold text-[var(--text-primary)]">{active.title}:</span>
          <span className="text-[var(--text-secondary)]">{active.description}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={stepIdx === 0}
            onClick={() => applyPreset(COMPETITION_DEMO_PRESETS[stepIdx - 1], stepIdx - 1)}
            className="inline-flex h-7 items-center gap-0.5 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-[11px] font-medium disabled:opacity-40"
          >
            <ChevronLeft className="h-3 w-3" /> Prev
          </button>
          <button
            type="button"
            disabled={stepIdx === COMPETITION_DEMO_PRESETS.length - 1}
            onClick={() => applyPreset(COMPETITION_DEMO_PRESETS[stepIdx + 1], stepIdx + 1)}
            className="inline-flex h-7 items-center gap-0.5 rounded bg-eco-primary px-2.5 text-[11px] font-semibold text-white disabled:opacity-40"
          >
            Next <ChevronRight className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => applyPreset(COMPETITION_DEMO_PRESETS[0], 0)}
            title="Reset demo to step 1"
            className="inline-flex h-7 items-center rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11px]"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={handleExit}
            aria-label="Exit demo mode and restore prior state"
            className="inline-flex h-7 items-center gap-1 rounded border border-rose-200 bg-[var(--bg-surface)] px-2 text-[11px] font-medium text-rose-700"
          >
            <X className="h-3 w-3" /> Exit
          </button>
        </div>
      </div>
    </div>
  );
}
