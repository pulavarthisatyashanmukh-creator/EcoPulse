import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { BuildingElectricitySummary } from '@/calculations';
import { formatNumber, formatPercent } from '@/utils';

function CustomTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: BuildingElectricitySummary }>;
}) {
  if (!active || !payload?.length) return null;
  const b = payload[0].payload;
  return (
    <div className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 shadow-md">
      <p className="text-[11.5px] font-semibold text-[var(--text-primary)]">
        {b.buildingName} ({b.buildingId})
      </p>
      <p className="mt-1 text-[11.5px] text-[var(--text-secondary)] tabular-nums">
        Consumption:{' '}
        <span className="font-semibold text-domain-electricity">
          {formatNumber(b.consumptionKwh, 0)} kWh
        </span>{' '}
        ({formatPercent(b.shareOfTotalPct, 1)})
      </p>
      <p className="text-[11.5px] text-[var(--text-secondary)] tabular-nums">
        Intensity:{' '}
        <span className="font-medium text-[var(--text-primary)]">
          {b.kwhPerOccupiedPersonDay !== null
            ? `${formatNumber(b.kwhPerOccupiedPersonDay, 2)} kWh/person-day`
            : 'N/A'}
        </span>
      </p>
    </div>
  );
}

interface BuildingDemandChartProps {
  buildings: BuildingElectricitySummary[];
}

export function BuildingDemandChart({ buildings }: BuildingDemandChartProps) {
  const data = buildings.map((b) => ({
    ...b,
    shortName: b.buildingName
      .replace('Academic ', '')
      .replace('Administration Block', 'Admin')
      .replace('Computer Laboratories', 'Comp. Labs')
      .replace('Central Library', 'Library')
      .replace('Workshop Block', 'Workshop')
      .replace('Student Hostel', 'Hostel'),
  }));

  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -6, bottom: 4 }}>
        <CartesianGrid
          strokeDasharray="3 3"
          stroke="var(--grid-line)"
          vertical={false}
        />
        <XAxis
          dataKey="shortName"
          tick={{ fill: 'var(--text-muted)', fontSize: 10.5 }}
          axisLine={{ stroke: 'var(--border-subtle)' }}
          tickLine={false}
          interval={0}
          angle={-20}
          textAnchor="end"
          height={46}
        />
        <YAxis
          tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => `${Math.round(v / 1000)}k`}
        />
        <Tooltip content={<CustomTooltip />} cursor={{ fill: 'var(--bg-surface-subtle)', opacity: 0.6 }} />
        <Bar
          dataKey="consumptionKwh"
          name="Electricity (kWh)"
          fill="#D97706"
          radius={[6, 6, 0, 0]}
          maxBarSize={36}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
