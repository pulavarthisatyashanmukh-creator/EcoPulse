import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  MonthlyElectricityPoint,
  MonthlyTransportationPoint,
  MonthlyWastePoint,
} from '@/calculations';
import { formatNumber, formatPercent } from '@/utils';

interface MonthlyTrendPoint {
  month: string;
  electricityTonnesCo2: number | null;
  transportTonnesCo2e: number | null;
  recyclingRatePct: number | null;
}

function CustomTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name: string; value: number | null; color: string; dataKey: string }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;

  return (
    <div className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 shadow-md">
      <p className="text-[11.5px] font-semibold text-[var(--text-primary)]">{label} 2027</p>
      <ul className="mt-1.5 space-y-1">
        {payload.map((entry) => (
          <li
            key={entry.dataKey}
            className="flex items-center justify-between gap-4 text-[11.5px]"
          >
            <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              {entry.name}
            </span>
            <span className="font-semibold text-[var(--text-primary)] tabular-nums">
              {entry.value === null
                ? 'N/A'
                : entry.dataKey === 'recyclingRatePct'
                  ? formatPercent(entry.value, 1)
                  : `${formatNumber(entry.value, 2)} t`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface MonthlyTrendsChartProps {
  electricityMonthly: MonthlyElectricityPoint[];
  transportationMonthly: MonthlyTransportationPoint[];
  wasteMonthly: MonthlyWastePoint[];
}

export function MonthlyTrendsChart({
  electricityMonthly,
  transportationMonthly,
  wasteMonthly,
}: MonthlyTrendsChartProps) {
  const byMonth = new Map<number, MonthlyTrendPoint>();

  for (const m of electricityMonthly) {
    byMonth.set(m.monthNumber, {
      month: m.monthName.slice(0, 3),
      electricityTonnesCo2: m.emissionsKgCo2 !== null ? m.emissionsKgCo2 / 1000 : null,
      transportTonnesCo2e: null,
      recyclingRatePct: null,
    });
  }
  for (const m of transportationMonthly) {
    const existing = byMonth.get(m.monthNumber) ?? {
      month: m.monthName.slice(0, 3),
      electricityTonnesCo2: null,
      transportTonnesCo2e: null,
      recyclingRatePct: null,
    };
    existing.transportTonnesCo2e =
      m.totalEmissionsKgCo2e !== null ? m.totalEmissionsKgCo2e / 1000 : null;
    byMonth.set(m.monthNumber, existing);
  }
  for (const m of wasteMonthly) {
    const existing = byMonth.get(m.monthNumber) ?? {
      month: m.monthName.slice(0, 3),
      electricityTonnesCo2: null,
      transportTonnesCo2e: null,
      recyclingRatePct: null,
    };
    existing.recyclingRatePct = m.recyclingRatePct;
    byMonth.set(m.monthNumber, existing);
  }

  const data = [...byMonth.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, val]) => val);

  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 4 }}>
        <CartesianGrid
          strokeDasharray="3 3"
          stroke="var(--grid-line)"
          vertical={false}
        />
        <XAxis
          dataKey="month"
          tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
          axisLine={{ stroke: 'var(--border-subtle)' }}
          tickLine={false}
        />
        <YAxis
          yAxisId="emissions"
          tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => `${v}t`}
        />
        <YAxis
          yAxisId="pct"
          orientation="right"
          domain={[0, 100]}
          tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => `${v}%`}
        />
        <Tooltip content={<CustomTooltip />} />
        <Legend wrapperStyle={{ fontSize: '11.5px', paddingTop: '8px' }} iconType="circle" />
        <Line
          yAxisId="emissions"
          type="monotone"
          dataKey="electricityTonnesCo2"
          name="Electricity (tCO2)"
          stroke="#D97706"
          strokeWidth={2.25}
          dot={{ r: 2.5 }}
          activeDot={{ r: 5 }}
          connectNulls
        />
        <Line
          yAxisId="emissions"
          type="monotone"
          dataKey="transportTonnesCo2e"
          name="Transport (tCO2e)"
          stroke="#2563EB"
          strokeWidth={2.25}
          dot={{ r: 2.5 }}
          activeDot={{ r: 5 }}
          connectNulls
        />
        <Line
          yAxisId="pct"
          type="monotone"
          dataKey="recyclingRatePct"
          name="Recycling Rate (%)"
          stroke="#059669"
          strokeWidth={2.25}
          dot={{ r: 2.5 }}
          activeDot={{ r: 5 }}
          connectNulls
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
