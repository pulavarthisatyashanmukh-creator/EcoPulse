import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  CategoryWasteSummary,
  LocationWasteSummary,
  MonthlyWastePoint,
  WasteHeatmapMatrix,
} from '@/calculations';
import { formatNumber, formatPercent } from '@/utils';

/* Material-wise waste distribution */
export function MaterialWasteChart({
  categories,
}: {
  categories: CategoryWasteSummary[];
}) {
  const data = [...categories].sort((a, b) => b.totalWasteKg - a.totalWasteKg);

  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" vertical={false} />
        <XAxis
          dataKey="wasteCategory"
          tick={{ fill: 'var(--text-muted)', fontSize: 10.5 }}
          axisLine={{ stroke: 'var(--border-subtle)' }}
          tickLine={false}
          interval={0}
          angle={-15}
          textAnchor="end"
          height={42}
        />
        <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
        <Tooltip
          formatter={(value, name) => [`${formatNumber(Number(value), 1)} kg`, String(name)]}
          contentStyle={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
            borderRadius: '8px',
            fontSize: '11.5px',
          }}
        />
        <Bar dataKey="recycledWasteKg" stackId="m" name="Recycled (kg)" fill="#059669" maxBarSize={36} />
        <Bar
          dataKey="unrecycledWasteKg"
          stackId="m"
          name="Unrecycled (kg)"
          fill="#94A3B8"
          radius={[5, 5, 0, 0]}
          maxBarSize={36}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

/* Location-wise waste generation */
export function LocationWasteChart({
  locations,
}: {
  locations: LocationWasteSummary[];
}) {
  const data = locations.map((l) => ({
    ...l,
    shortName: l.campusLocation
      .replace('Academic ', '')
      .replace('Administration Block', 'Admin')
      .replace('Computer Laboratories', 'Comp. Labs')
      .replace('Central Library', 'Library')
      .replace('Auditorium and Common Areas', 'Auditorium+')
      .replace('Student Hostel', 'Hostel'),
  }));

  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" horizontal={false} />
        <XAxis type="number" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={{ stroke: 'var(--border-subtle)' }} tickLine={false} />
        <YAxis type="category" dataKey="shortName" width={88} tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} axisLine={false} tickLine={false} />
        <Tooltip
          formatter={(value) => [`${formatNumber(Number(value), 1)} kg`, 'Total Waste']}
          contentStyle={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
            borderRadius: '8px',
            fontSize: '11.5px',
          }}
        />
        <Bar dataKey="totalWasteKg" name="Total Waste (kg)" fill="#059669" radius={[0, 5, 5, 0]} barSize={18} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/* Monthly recycling rate performance line chart */
export function MonthlyRecyclingRateChart({
  data,
}: {
  data: MonthlyWastePoint[];
}) {
  const chartData = data.map((m) => ({
    month: m.monthName.slice(0, 3),
    rate: m.recyclingRatePct,
  }));

  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <LineChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" vertical={false} />
        <XAxis dataKey="month" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={{ stroke: 'var(--border-subtle)' }} tickLine={false} />
        <YAxis
          domain={[0, 100]}
          tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => `${v}%`}
        />
        <Tooltip
          formatter={(value) => [formatPercent(Number(value), 2), 'Weighted Recycling Rate']}
          contentStyle={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
            borderRadius: '8px',
            fontSize: '11.5px',
          }}
        />
        <Line type="monotone" dataKey="rate" name="Recycling Rate (%)" stroke="#059669" strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }} />
      </LineChart>
    </ResponsiveContainer>
  );
}

/* Waste category × location weighted recycling rate heatmap */
export function WasteCategoryHeatmap({
  matrix,
}: {
  matrix: WasteHeatmapMatrix;
}) {
  const getCellStyle = (rate: number | null) => {
    if (rate === null) {
      return { bg: 'var(--bg-surface-subtle)', text: 'var(--text-muted)' };
    }
    if (rate >= 70) return { bg: '#065F46', text: '#ECFDF5' };
    if (rate >= 55) return { bg: '#059669', text: '#FFFFFF' };
    if (rate >= 40) return { bg: '#34D399', text: '#064E3B' };
    if (rate >= 25) return { bg: '#FCD34D', text: '#78350F' };
    return { bg: '#FCA5A5', text: '#7F1D1D' };
  };

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-left text-[11.5px]">
        <caption className="sr-only">
          Weighted recycling rate heatmap by campus location and waste category
        </caption>
        <thead>
          <tr>
            <th className="border-b border-[var(--border-subtle)] px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Location
            </th>
            {matrix.categories.map((cat) => (
              <th
                key={cat}
                className="border-b border-[var(--border-subtle)] px-2.5 py-2 text-center text-[11px] font-semibold text-[var(--text-muted)]"
              >
                {cat}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {matrix.locations.map((loc) => (
            <tr key={loc.id} className="border-b border-[var(--border-subtle)] last:border-b-0">
              <td className="px-3 py-2 font-medium text-[var(--text-primary)] whitespace-nowrap">
                {loc.name}
              </td>
              {matrix.categories.map((cat) => {
                const cell = matrix.cells[`${loc.id}|${cat}`];
                const style = getCellStyle(cell?.recyclingRatePct ?? null);
                return (
                  <td key={cat} className="p-1 text-center">
                    <div
                      className="rounded-md px-2 py-1.5 font-semibold tabular-nums"
                      style={{ backgroundColor: style.bg, color: style.text }}
                      title={
                        cell && cell.totalKg > 0
                          ? `${loc.name} · ${cat}: ${formatNumber(cell.recycledKg, 1)} / ${formatNumber(cell.totalKg, 1)} kg (${formatPercent(cell.recyclingRatePct ?? 0, 1)})`
                          : 'No records in current filter'
                      }
                    >
                      {cell?.recyclingRatePct !== null && cell?.recyclingRatePct !== undefined
                        ? `${cell.recyclingRatePct.toFixed(0)}%`
                        : '—'}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
