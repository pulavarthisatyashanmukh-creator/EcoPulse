import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { BudgetOptimizationResult } from '@/optimization';
import { formatCurrencyINR, formatNumber, formatPercent } from '@/utils';

/* 1. Budget Allocation Donut */
export function BudgetAllocationDonutChart({ result }: { result: BudgetOptimizationResult }) {
  const portfolio = result.selectedPortfolio;
  if (result.availableBudgetInr <= 0 || !portfolio) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
        {result.availableBudgetInr <= 0
          ? 'Budget is ₹0 — no investment allocation.'
          : 'No valid portfolio inside current constraints.'}
      </div>
    );
  }

  let elec = 0;
  let trans = 0;
  let waste = 0;
  for (const item of portfolio.attributedItems) {
    if (item.intervention.category === 'electricity') elec += item.intervention.implementationCostInr;
    else if (item.intervention.category === 'transportation') trans += item.intervention.implementationCostInr;
    else waste += item.intervention.implementationCostInr;
  }
  const unallocated = Math.max(0, portfolio.remainingBudgetInr);

  const data = [
    { name: 'Electricity', value: elec, color: '#D97706' },
    { name: 'Transportation', value: trans, color: '#2563EB' },
    { name: 'Waste', value: waste, color: '#059669' },
    { name: 'Unallocated', value: unallocated, color: '#CBD5E1' },
  ].filter((d) => d.value > 0);

  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius="54%" outerRadius="82%" paddingAngle={2}>
          {data.map((d) => (
            <Cell key={d.name} fill={d.color} stroke="var(--bg-surface)" strokeWidth={2} />
          ))}
        </Pie>
        <Tooltip
          formatter={(v) => {
            const num = Number(v);
            const pct = result.availableBudgetInr > 0 ? (num / result.availableBudgetInr) * 100 : 0;
            return [`${formatCurrencyINR(num)} (${formatPercent(pct, 1)})`, 'Allocation'];
          }}
          contentStyle={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)', borderRadius: '8px', fontSize: '11.5px' }}
        />
        <Legend wrapperStyle={{ fontSize: '11px' }} iconType="circle" />
      </PieChart>
    </ResponsiveContainer>
  );
}

/* 2. Investment vs Carbon Reduction Frontier (step chart) */
export function BudgetFrontierChart({ result }: { result: BudgetOptimizationResult }) {
  const data = result.frontier.map((p) => ({
    budgetLakhs: p.budgetInr / 100000,
    reductionPct: p.maxReductionPct,
    tonnes: p.maxSavingsKgCo2e / 1000,
  }));

  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <LineChart data={data} margin={{ top: 10, right: 16, left: -10, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" vertical={false} />
        <XAxis
          dataKey="budgetLakhs"
          tickFormatter={(v) => `₹${v}L`}
          tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
          axisLine={{ stroke: 'var(--border-subtle)' }}
          tickLine={false}
        />
        <YAxis
          tickFormatter={(v) => `${v}%`}
          tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip
          labelFormatter={(v) => `Budget: ₹${v} Lakh`}
          formatter={(value) => [formatPercent(Number(value), 2), 'Max Modeled Reduction']}
          contentStyle={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)', borderRadius: '8px', fontSize: '11.5px' }}
        />
        <ReferenceLine
          x={result.availableBudgetInr / 100000}
          stroke="#064E3B"
          strokeDasharray="4 4"
        />
        <Line type="stepAfter" dataKey="reductionPct" name="Max Reduction %" stroke="#059669" strokeWidth={2.5} dot={{ r: 3 }} />
      </LineChart>
    </ResponsiveContainer>
  );
}

/* 3. Standalone Carbon Savings Efficiency (kg CO2e per INR) */
export function InterventionEfficiencyChart({ result }: { result: BudgetOptimizationResult }) {
  const data = result.standaloneEfficiencies
    .filter((s) => s.carbonSavingsPerInr > 0)
    .slice(0, 10)
    .map((s) => ({
      name: s.intervention.name.length > 26 ? `${s.intervention.name.slice(0, 24)}…` : s.intervention.name,
      kgPerInr: s.carbonSavingsPerInr,
      color: s.intervention.category === 'electricity' ? '#D97706' : '#2563EB',
    }));

  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" horizontal={false} />
        <XAxis type="number" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={{ stroke: 'var(--border-subtle)' }} tickLine={false} />
        <YAxis type="category" dataKey="name" width={155} tick={{ fill: 'var(--text-secondary)', fontSize: 10.5 }} axisLine={false} tickLine={false} />
        <Tooltip
          formatter={(v) => [`${formatNumber(Number(v), 2)} kg CO2e / ₹`, 'Standalone Efficiency']}
          contentStyle={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)', borderRadius: '8px', fontSize: '11.5px' }}
        />
        <Bar dataKey="kgPerInr" radius={[0, 5, 5, 0]} barSize={16}>
          {data.map((d) => (
            <Cell key={d.name} fill={d.color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/* 4. Budget vs Target Reduction Gap */
export function BudgetTargetGapChart({ result }: { result: BudgetOptimizationResult }) {
  const b = result.targetBridge;
  const data = [
    { label: 'Requested Target', pct: b.targetReductionPct ?? 0, color: '#064E3B' },
    { label: 'Affordable in Budget', pct: b.affordableReductionPct, color: '#2563EB' },
    { label: 'Catalog Maximum', pct: b.maxCatalogReductionPct, color: '#059669' },
  ];

  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" vertical={false} />
        <XAxis dataKey="label" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} axisLine={{ stroke: 'var(--border-subtle)' }} tickLine={false} />
        <YAxis tickFormatter={(v) => `${v}%`} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
        <Tooltip
          formatter={(v) => [formatPercent(Number(v), 2), 'Reduction %']}
          contentStyle={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)', borderRadius: '8px', fontSize: '11.5px' }}
        />
        <Bar dataKey="pct" radius={[6, 6, 0, 0]} maxBarSize={56}>
          {data.map((d) => (
            <Cell key={d.label} fill={d.color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
