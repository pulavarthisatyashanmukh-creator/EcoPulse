import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ModeTransportationSummary } from '@/calculations';
import { formatNumber, formatPercent } from '@/utils';

function getModeColor(mode: ModeTransportationSummary): string {
  if (mode.isActive) return '#059669';
  if (mode.isGreen) return '#2563EB';
  return '#D97706';
}

function CustomTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: ModeTransportationSummary }>;
}) {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload;
  return (
    <div className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 shadow-md">
      <p className="text-[11.5px] font-semibold text-[var(--text-primary)]">
        {item.transportMode} ({item.modeId})
      </p>
      <p className="mt-1 text-[11.5px] text-[var(--text-secondary)]">
        Category: <span className="font-medium text-[var(--text-primary)]">{item.modeCategory}</span>
      </p>
      <p className="text-[11.5px] text-[var(--text-secondary)] tabular-nums">
        Emissions:{' '}
        <span className="font-semibold text-[var(--text-primary)]">
          {item.totalEmissionsKgCo2e !== null
            ? `${formatNumber(item.totalEmissionsKgCo2e / 1000, 2)} tCO2e`
            : 'Unavailable'}
        </span>
      </p>
      <p className="text-[11.5px] text-[var(--text-secondary)] tabular-nums">
        Passenger-km:{' '}
        <span className="font-medium text-[var(--text-primary)]">
          {formatNumber(item.totalPassengerKm, 0)} ({formatPercent(item.shareOfPassengerKmPct, 1)})
        </span>
      </p>
    </div>
  );
}

interface CommuteMixChartProps {
  modes: ModeTransportationSummary[];
}

export function CommuteMixChart({ modes }: CommuteMixChartProps) {
  const data = [...modes].sort((a, b) => b.totalPassengerKm - a.totalPassengerKm);

  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart
        data={data}
        layout="vertical"
        margin={{ top: 4, right: 18, left: 10, bottom: 4 }}
      >
        <CartesianGrid
          strokeDasharray="3 3"
          stroke="var(--grid-line)"
          horizontal={false}
        />
        <XAxis
          type="number"
          tickFormatter={(v) => `${v}%`}
          tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
          axisLine={{ stroke: 'var(--border-subtle)' }}
          tickLine={false}
        />
        <YAxis
          type="category"
          dataKey="transportMode"
          width={92}
          tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip content={<CustomTooltip />} cursor={{ fill: 'var(--bg-surface-subtle)', opacity: 0.6 }} />
        <Bar
          dataKey="shareOfPassengerKmPct"
          name="Passenger-km Share %"
          radius={[0, 6, 6, 0]}
          barSize={20}
        >
          {data.map((entry) => (
            <Cell key={entry.modeId} fill={getModeColor(entry)} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
