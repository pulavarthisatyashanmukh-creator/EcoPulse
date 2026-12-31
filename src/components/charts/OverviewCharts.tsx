import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  ModeTransportationSummary,
  MonthlyElectricityPoint,
  MonthlyWastePoint,
  QuantifiedFootprintSummary,
  ScenarioEvaluationResult,
} from '@/calculations';
import { formatNumber, formatPercent } from '@/utils';

/* 1. Carbon Footprint Distribution Donut Chart */
export function FootprintDonutChart({ snapshot }: { snapshot: QuantifiedFootprintSummary }) {
  const data: Array<{ name: string; value: number; color: string }> = [];

  if (snapshot.electricityEmissionsKgCo2 !== null && snapshot.electricityEmissionsKgCo2 > 0) {
    data.push({
      name: 'Electricity (CO2 as CO2e)',
      value: snapshot.electricityEmissionsKgCo2,
      color: '#D97706',
    });
  }
  if (
    snapshot.transportationEmissionsKgCo2e !== null &&
    snapshot.transportationEmissionsKgCo2e > 0
  ) {
    data.push({
      name: 'Transportation (CO2e)',
      value: snapshot.transportationEmissionsKgCo2e,
      color: '#2563EB',
    });
  }
  // ONLY include organic waste if user explicitly enabled treatment assumptions (never zero slice)
  if (
    snapshot.wasteIncluded &&
    snapshot.organicWasteEmissionsKgCo2e !== null &&
    snapshot.organicWasteEmissionsKgCo2e > 0
  ) {
    data.push({
      name: 'Organic Waste (Assumed)',
      value: snapshot.organicWasteEmissionsKgCo2e,
      color: '#059669',
    });
  }

  const total = data.reduce((acc, d) => acc + d.value, 0);

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius="54%"
              outerRadius="82%"
              paddingAngle={2}
            >
              {data.map((entry) => (
                <Cell key={entry.name} fill={entry.color} stroke="var(--bg-surface)" strokeWidth={2} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value) => {
                const num = Number(value);
                const pct = total > 0 ? (num / total) * 100 : 0;
                return [`${formatNumber(num / 1000, 2)} tCO2e (${formatPercent(pct, 1)})`, 'Share'];
              }}
              contentStyle={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-strong)',
                borderRadius: '8px',
                fontSize: '11.5px',
              }}
            />
            <Legend wrapperStyle={{ fontSize: '11px' }} iconType="circle" />
          </PieChart>
        </ResponsiveContainer>
      </div>
      {!snapshot.wasteIncluded && (
        <p className="mt-1 text-center text-[10.5px] text-[var(--text-muted)]">
          Waste CO2e is excluded (not quantified) — never plotted as a zero slice.
        </p>
      )}
    </div>
  );
}

/* 3. Monthly Electricity Consumption Bar Chart */
export function MonthlyElectricityBarChart({ data }: { data: MonthlyElectricityPoint[] }) {
  const chartData = data.map((m) => ({
    month: m.monthName.slice(0, 3),
    kwh: m.consumptionKwh,
  }));

  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={chartData} margin={{ top: 8, right: 8, left: -8, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" vertical={false} />
        <XAxis
          dataKey="month"
          tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
          axisLine={{ stroke: 'var(--border-subtle)' }}
          tickLine={false}
        />
        <YAxis
          tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => `${Math.round(v / 1000)}k`}
        />
        <Tooltip
          formatter={(value) => [`${formatNumber(Number(value), 0)} kWh`, 'Electricity']}
          contentStyle={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
            borderRadius: '8px',
            fontSize: '11.5px',
          }}
        />
        <Bar dataKey="kwh" name="Electricity (kWh)" fill="#D97706" radius={[5, 5, 0, 0]} maxBarSize={32} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/* 4. Recycled vs Unrecycled Waste Stacked Bar Chart */
export function WasteStackedBarChart({ data }: { data: MonthlyWastePoint[] }) {
  const chartData = data.map((m) => ({
    month: m.monthName.slice(0, 3),
    recycled: m.recycledWasteKg,
    unrecycled: m.unrecycledWasteKg,
  }));

  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" vertical={false} />
        <XAxis
          dataKey="month"
          tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
          axisLine={{ stroke: 'var(--border-subtle)' }}
          tickLine={false}
        />
        <YAxis
          tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => `${Math.round(v)}`}
        />
        <Tooltip
          formatter={(value, name) => [`${formatNumber(Number(value), 1)} kg`, String(name)]}
          contentStyle={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
            borderRadius: '8px',
            fontSize: '11.5px',
          }}
        />
        <Legend wrapperStyle={{ fontSize: '11.5px', paddingTop: '6px' }} iconType="circle" />
        <Bar dataKey="recycled" stackId="waste" name="Recycled (kg)" fill="#059669" maxBarSize={30} />
        <Bar
          dataKey="unrecycled"
          stackId="waste"
          name="Unrecycled (kg)"
          fill="#94A3B8"
          radius={[5, 5, 0, 0]}
          maxBarSize={30}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

/* 5. Transportation Mode Emission Comparison Chart */
export function TransportModeEmissionsChart({ modes }: { modes: ModeTransportationSummary[] }) {
  const chartData = modes.map((m) => ({
    mode: m.transportMode,
    tonnesCo2e: (m.totalEmissionsKgCo2e ?? 0) / 1000,
    color: m.isActive ? '#059669' : m.isGreen ? '#2563EB' : '#D97706',
  }));

  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" vertical={false} />
        <XAxis
          dataKey="mode"
          tick={{ fill: 'var(--text-muted)', fontSize: 10.5 }}
          axisLine={{ stroke: 'var(--border-subtle)' }}
          tickLine={false}
          interval={0}
          angle={-18}
          textAnchor="end"
          height={44}
        />
        <YAxis
          tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => `${v}t`}
        />
        <Tooltip
          formatter={(value) => [`${formatNumber(Number(value), 2)} tCO2e`, 'Emissions']}
          contentStyle={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
            borderRadius: '8px',
            fontSize: '11.5px',
          }}
        />
        <Bar dataKey="tonnesCo2e" name="Emissions (tCO2e)" radius={[5, 5, 0, 0]} maxBarSize={38}>
          {chartData.map((entry) => (
            <Cell key={entry.mode} fill={entry.color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/* 6. Baseline vs Scenario Grouped Bar Chart */
export function BaselineVsScenarioChart({ scenario }: { scenario: ScenarioEvaluationResult }) {
  const data = [
    {
      source: 'Electricity',
      baseline: (scenario.baselineElectricityEmissionsKgCo2 ?? 0) / 1000,
      proposed: (scenario.projectedElectricityEmissionsKgCo2 ?? 0) / 1000,
    },
    {
      source: 'Transportation',
      baseline: (scenario.baselineTransportEmissionsKgCo2e ?? 0) / 1000,
      proposed: (scenario.projectedTransportEmissionsKgCo2e ?? 0) / 1000,
    },
    {
      source: 'Combined Quantified',
      baseline: (scenario.baselineCombinedEmissionsKgCo2e ?? 0) / 1000,
      proposed: (scenario.projectedCombinedEmissionsKgCo2e ?? 0) / 1000,
    },
  ];

  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" vertical={false} />
        <XAxis
          dataKey="source"
          tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
          axisLine={{ stroke: 'var(--border-subtle)' }}
          tickLine={false}
        />
        <YAxis
          tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => `${v}t`}
        />
        <Tooltip
          formatter={(value, name) => [`${formatNumber(Number(value), 2)} tCO2e`, String(name)]}
          contentStyle={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
            borderRadius: '8px',
            fontSize: '11.5px',
          }}
        />
        <Legend wrapperStyle={{ fontSize: '11.5px', paddingTop: '6px' }} iconType="circle" />
        <Bar dataKey="baseline" name="Baseline (tCO2e)" fill="#64748B" radius={[5, 5, 0, 0]} maxBarSize={36} />
        <Bar dataKey="proposed" name="Proposed (tCO2e)" fill="#10B981" radius={[5, 5, 0, 0]} maxBarSize={36} />
      </BarChart>
    </ResponsiveContainer>
  );
}
