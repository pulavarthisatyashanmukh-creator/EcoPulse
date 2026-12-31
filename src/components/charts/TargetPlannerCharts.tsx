import { useEffect, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  EvaluatedCandidate,
  RankedStrategy,
  TargetOptimizationResult,
} from '@/optimization';
import { formatNumber, formatPercent } from '@/utils';

/* 1. Target Feasibility Gauge */
export function TargetFeasibilityGauge({ result }: { result: TargetOptimizationResult }) {
  const target = Math.max(0, Math.min(100, result.targetReductionPct));
  const achieved = Math.max(
    0,
    Math.min(100, result.primaryStrategy?.candidate.achievedReductionPct ?? 0),
  );
  const maxPct = Math.max(0, Math.min(100, result.maxAchievableReductionPct ?? 0));

  const barColor =
    result.status === 'ACHIEVABLE' || result.status === 'TARGET_ALREADY_ACHIEVED'
      ? '#10B981'
      : result.status === 'NEAR_LIMITS'
        ? '#F59E0B'
        : '#EF4444';

  return (
    <div className="space-y-4">
      <div className="relative h-7 w-full overflow-hidden rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]">
        {/* Modeled maximum background band */}
        <div
          className="absolute inset-y-0 left-0 bg-emerald-200/50 dark:bg-emerald-900/40"
          style={{ width: `${maxPct}%` }}
          title={`Modeled maximum: ${formatPercent(maxPct, 2)}`}
        />
        {/* Recommended projected reduction */}
        <div
          className="absolute inset-y-0 left-0 transition-all duration-300"
          style={{ width: `${achieved}%`, backgroundColor: barColor }}
          title={`Projected reduction: ${formatPercent(achieved, 2)}`}
        />
        {/* Desired target marker */}
        <div
          className="absolute inset-y-0 w-0.5 bg-[var(--text-primary)]"
          style={{ left: `${target}%` }}
          title={`Desired target: ${formatPercent(target, 1)}`}
        />
      </div>

      <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/50 p-2">
          <div className="text-[var(--text-muted)]">Desired Target</div>
          <div className="mt-0.5 font-display text-sm font-bold text-[var(--text-primary)] tabular-nums">
            {formatPercent(target, 1)}
          </div>
        </div>
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/50 p-2">
          <div className="text-[var(--text-muted)]">Projected Reduction</div>
          <div className="mt-0.5 font-display text-sm font-bold tabular-nums" style={{ color: barColor }}>
            {result.primaryStrategy ? formatPercent(achieved, 2) : 'None'}
          </div>
        </div>
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/50 p-2">
          <div className="text-[var(--text-muted)]">Modeled Maximum</div>
          <div className="mt-0.5 font-display text-sm font-bold text-eco-primary tabular-nums dark:text-eco-accent">
            {formatPercent(maxPct, 2)}
          </div>
        </div>
      </div>
    </div>
  );
}

/* 2. Reduction Contribution Breakdown */
export function ReductionContributionChart({ strategy }: { strategy: RankedStrategy }) {
  const totalAvoided = strategy.candidate.avoidedEmissionsKgCo2e;
  const data = [
    {
      source: 'Electricity (CO2)',
      savedTonnes: strategy.candidate.electricityEmissionsAvoidedKgCo2 / 1000,
      sharePct:
        totalAvoided > 0
          ? (strategy.candidate.electricityEmissionsAvoidedKgCo2 / totalAvoided) * 100
          : 0,
      color: '#D97706',
    },
    {
      source: 'Transportation (CO2e)',
      savedTonnes: strategy.candidate.transportEmissionsAvoidedKgCo2e / 1000,
      sharePct:
        totalAvoided > 0
          ? (strategy.candidate.transportEmissionsAvoidedKgCo2e / totalAvoided) * 100
          : 0,
      color: '#2563EB',
    },
  ];

  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" vertical={false} />
        <XAxis dataKey="source" tick={{ fill: 'var(--text-secondary)', fontSize: 11.5 }} axisLine={{ stroke: 'var(--border-subtle)' }} tickLine={false} />
        <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}t`} />
        <Tooltip
          formatter={(value, _name, props) => {
            const p = props?.payload as { sharePct: number };
            return [`${formatNumber(Number(value), 2)} tCO2e (${formatPercent(p?.sharePct ?? 0, 1)})`, 'Avoided'];
          }}
          contentStyle={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)', borderRadius: '8px', fontSize: '11.5px' }}
        />
        <Bar dataKey="savedTonnes" radius={[6, 6, 0, 0]} maxBarSize={64}>
          {data.map((entry) => (
            <Cell key={entry.source} fill={entry.color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/* 3. Strategy Comparison Grouped Bar Chart */
export function StrategyComparisonChart({ result }: { result: TargetOptimizationResult }) {
  const baselineTonnes = (result.baselineFootprintKgCo2e ?? 0) / 1000;
  const targetTonnes = (result.targetFootprintKgCo2e ?? 0) / 1000;

  const data = [
    { name: 'Baseline', tonnes: baselineTonnes, color: '#64748B' },
    ...result.strategies.map((s) => ({
      name: s.name,
      tonnes: s.candidate.projectedFootprintKgCo2e / 1000,
      color: s.id === 'balanced' ? '#059669' : s.id === 'electricity' ? '#D97706' : '#2563EB',
    })),
  ];

  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={data} margin={{ top: 12, right: 16, left: -12, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" vertical={false} />
        <XAxis dataKey="name" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} axisLine={{ stroke: 'var(--border-subtle)' }} tickLine={false} />
        <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}t`} />
        <Tooltip
          formatter={(v) => [`${formatNumber(Number(v), 2)} tCO2e`, 'Projected Footprint']}
          contentStyle={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)', borderRadius: '8px', fontSize: '11.5px' }}
        />
        {result.targetFootprintKgCo2e !== null && (
          <ReferenceLine
            y={targetTonnes}
            stroke="#064E3B"
            strokeDasharray="4 4"
            strokeWidth={2}
            label={{
              value: `Target (${formatNumber(targetTonnes, 0)}t)`,
              position: 'insideTopRight',
              fill: '#064E3B',
              fontSize: 10.5,
            }}
          />
        )}
        <Bar dataKey="tonnes" radius={[6, 6, 0, 0]} maxBarSize={54}>
          {data.map((d) => (
            <Cell key={d.name} fill={d.color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/* 4. Interactive 2D Feasible Strategy Map (Canvas — renders up to 3,111 candidates instantly!) */
export function FeasibleStrategyCanvasMap({
  candidates,
  selectedCandidate,
  onSelectCandidate,
}: {
  candidates: EvaluatedCandidate[];
  selectedCandidate: EvaluatedCandidate | null;
  onSelectCandidate?: (candidate: EvaluatedCandidate) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hovered, setHovered] = useState<EvaluatedCandidate | null>(null);

  const width = 520;
  const height = 270;
  const pad = { top: 16, right: 20, bottom: 38, left: 46 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, width, height);

    const cellW = Math.max(2, plotW / 51);
    const cellH = Math.max(2, plotH / 61);

    // Draw candidate cells
    for (const c of candidates) {
      const x = pad.left + (c.electricityReductionPct / 50) * (plotW - cellW);
      const y = pad.top + plotH - ((c.transportShiftPct / 60) * (plotH - cellH)) - cellH;

      ctx.fillStyle = c.feasible
        ? c.neutralBalancedEffortScore < 35
          ? '#059669'
          : c.neutralBalancedEffortScore < 65
            ? '#34D399'
            : '#6EE7B7'
        : '#E2E8F0';
      ctx.fillRect(x, y, cellW + 0.6, cellH + 0.6);
    }

    // Axes
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.left, pad.top);
    ctx.lineTo(pad.left, pad.top + plotH);
    ctx.lineTo(pad.left + plotW, pad.top + plotH);
    ctx.stroke();

    // Axis labels
    ctx.fillStyle = '#475569';
    ctx.font = '11px Inter, sans-serif';
    ctx.textAlign = 'center';
    for (let e = 0; e <= 50; e += 10) {
      const x = pad.left + (e / 50) * plotW;
      ctx.fillText(`${e}%`, x, pad.top + plotH + 16);
    }
    ctx.fillText('Electricity Reduction %', pad.left + plotW / 2, height - 6);

    ctx.textAlign = 'right';
    for (let t = 0; t <= 60; t += 15) {
      const y = pad.top + plotH - (t / 60) * plotH + 4;
      ctx.fillText(`${t}%`, pad.left - 8, y);
    }

    // Selected recommendation marker
    if (selectedCandidate) {
      const sx = pad.left + (selectedCandidate.electricityReductionPct / 50) * (plotW - cellW) + cellW / 2;
      const sy = pad.top + plotH - ((selectedCandidate.transportShiftPct / 60) * (plotH - cellH)) - cellH / 2;
      ctx.beginPath();
      ctx.arc(sx, sy, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#064E3B';
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }, [candidates, selectedCandidate, plotH, plotW, pad.left, pad.top]);

  const findNearest = (clientX: number, clientY: number): EvaluatedCandidate | null => {
    const canvas = canvasRef.current;
    if (!canvas || candidates.length === 0) return null;
    const rect = canvas.getBoundingClientRect();
    const scaleX = width / rect.width;
    const scaleY = height / rect.height;
    const mx = (clientX - rect.left) * scaleX;
    const my = (clientY - rect.top) * scaleY;

    const eApprox = Math.round(((mx - pad.left) / plotW) * 50);
    const tApprox = Math.round(((pad.top + plotH - my) / plotH) * 60);

    let best: EvaluatedCandidate | null = null;
    let bestDist = 10;
    for (const c of candidates) {
      const d = Math.abs(c.electricityReductionPct - eApprox) + Math.abs(c.transportShiftPct - tApprox);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    return best;
  };

  return (
    <div className="space-y-2.5">
      <div className="overflow-x-auto">
        <canvas
          ref={canvasRef}
          width={width}
          height={height}
          role="img"
          aria-label="2D feasible strategy map plotting electricity reduction vs transportation shift"
          onMouseMove={(e) => setHovered(findNearest(e.clientX, e.clientY))}
          onMouseLeave={() => setHovered(null)}
          onClick={(e) => {
            const hit = findNearest(e.clientX, e.clientY);
            if (hit && onSelectCandidate) onSelectCandidate(hit);
          }}
          className="h-auto w-full max-w-[600px] cursor-crosshair rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" /> Feasible (lower effort)</span>
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-emerald-300" /> Feasible (higher effort)</span>
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-slate-200" /> Infeasible</span>
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-eco-primary" /> Recommended</span>
        </div>
        {hovered && (
          <span className="rounded bg-[var(--bg-surface-subtle)] px-2 py-0.5 font-medium text-[var(--text-primary)] tabular-nums">
            Elec −{hovered.electricityReductionPct}% · Commute {hovered.transportShiftPct}% → {formatPercent(hovered.achievedReductionPct, 2)} ({hovered.feasible ? 'Feasible' : 'Short'})
          </span>
        )}
      </div>
    </div>
  );
}
