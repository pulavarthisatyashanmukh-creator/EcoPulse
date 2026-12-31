import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  HolidayComparison,
  MonthlyTransportationPoint,
} from '@/calculations';
import type { EmissionFactorRecord } from '@/types';
import { formatNumber } from '@/utils';

/* Monthly passenger-km travel trend */
export function MonthlyPassengerKmChart({
  data,
}: {
  data: MonthlyTransportationPoint[];
}) {
  const chartData = data.map((m) => ({
    month: m.monthName.slice(0, 3),
    pkmThousands: m.totalPassengerKm / 1000,
  }));

  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <LineChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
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
          tickFormatter={(v) => `${v}k`}
        />
        <Tooltip
          formatter={(value) => [`${formatNumber(Number(value), 1)}k p-km`, 'Passenger Travel']}
          contentStyle={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
            borderRadius: '8px',
            fontSize: '11.5px',
          }}
        />
        <Line
          type="monotone"
          dataKey="pkmThousands"
          name="Passenger-km (thousands)"
          stroke="#2563EB"
          strokeWidth={2.5}
          dot={{ r: 3 }}
          activeDot={{ r: 5 }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

/* Regular day vs illustrative holiday daily average comparison */
export function HolidayVsRegularChart({
  comparison,
}: {
  comparison: HolidayComparison;
}) {
  const data = [
    {
      label: `Regular Days (${comparison.regularDaysCount}d)`,
      avgEmissionsKg: comparison.regularAvgDailyEmissionsKgCo2e ?? 0,
      avgPkm: comparison.regularAvgDailyPassengerKm ?? 0,
    },
    {
      label: `Holidays (${comparison.holidayDaysCount}d)`,
      avgEmissionsKg: comparison.holidayAvgDailyEmissionsKgCo2e ?? 0,
      avgPkm: comparison.holidayAvgDailyPassengerKm ?? 0,
    },
  ];

  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={data} margin={{ top: 8, right: 16, left: -8, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fill: 'var(--text-secondary)', fontSize: 11.5 }}
          axisLine={{ stroke: 'var(--border-subtle)' }}
          tickLine={false}
        />
        <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
        <Tooltip
          formatter={(value) => [`${formatNumber(Number(value), 1)} kg CO2e/day`, 'Avg Emissions']}
          contentStyle={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
            borderRadius: '8px',
            fontSize: '11.5px',
          }}
        />
        <Bar
          dataKey="avgEmissionsKg"
          name="Avg Daily Emissions (kg CO2e)"
          fill="#2563EB"
          radius={[6, 6, 0, 0]}
          maxBarSize={64}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

/* Per-passenger-km emission factor comparison */
export function TransportFactorComparisonChart({
  factors,
}: {
  factors: EmissionFactorRecord[];
}) {
  const transportFactors = factors
    .filter((f) => f.category === 'Transportation' && f.factorValue !== null)
    .map((f) => {
      const grams = f.factorUnit.toLowerCase().startsWith('kg ')
        ? (f.factorValue ?? 0) * 1000
        : (f.factorValue ?? 0);
      return {
        mode: f.applicableItem,
        factorId: f.factorId,
        gPerPkm: grams,
        color: grams === 0 ? '#059669' : grams <= 50 ? '#2563EB' : '#D97706',
      };
    })
    .sort((a, b) => b.gPerPkm - a.gPerPkm);

  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart
        data={transportFactors}
        layout="vertical"
        margin={{ top: 4, right: 18, left: 10, bottom: 4 }}
      >
        <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" horizontal={false} />
        <XAxis
          type="number"
          tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
          axisLine={{ stroke: 'var(--border-subtle)' }}
          tickLine={false}
          tickFormatter={(v) => `${v} g`}
        />
        <YAxis
          type="category"
          dataKey="mode"
          width={92}
          tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip
          formatter={(value) => [`${formatNumber(Number(value), 0)} g CO2e / p-km`, 'Factor']}
          contentStyle={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
            borderRadius: '8px',
            fontSize: '11.5px',
          }}
        />
        <Bar dataKey="gPerPkm" name="g CO2e / p-km" radius={[0, 6, 6, 0]} barSize={20}>
          {transportFactors.map((entry) => (
            <Cell key={entry.factorId} fill={entry.color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
