import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  BuildingElectricitySummary,
  DailyElectricityPoint,
  WeekdayWeekendDailyAvg,
} from '@/calculations';
import { formatNumber } from '@/utils';

/* Building consumption per occupied person-day */
export function BuildingIntensityChart({
  buildings,
}: {
  buildings: BuildingElectricitySummary[];
}) {
  const data = [...buildings]
    .filter((b) => b.kwhPerOccupiedPersonDay !== null)
    .sort((a, b) => (b.kwhPerOccupiedPersonDay ?? 0) - (a.kwhPerOccupiedPersonDay ?? 0))
    .map((b) => ({
      name: b.buildingName
        .replace('Academic ', '')
        .replace('Administration Block', 'Admin')
        .replace('Computer Laboratories', 'Comp. Labs')
        .replace('Central Library', 'Library')
        .replace('Workshop Block', 'Workshop')
        .replace('Student Hostel', 'Hostel'),
      intensity: b.kwhPerOccupiedPersonDay ?? 0,
      type: b.buildingType,
    }));

  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" vertical={false} />
        <XAxis
          dataKey="name"
          tick={{ fill: 'var(--text-muted)', fontSize: 10.5 }}
          axisLine={{ stroke: 'var(--border-subtle)' }}
          tickLine={false}
          interval={0}
          angle={-18}
          textAnchor="end"
          height={44}
        />
        <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
        <Tooltip
          formatter={(value) => [`${formatNumber(Number(value), 2)} kWh / person-day`, 'Intensity']}
          contentStyle={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
            borderRadius: '8px',
            fontSize: '11.5px',
          }}
        />
        <Bar
          dataKey="intensity"
          name="kWh / occupied person-day"
          fill="#B45309"
          radius={[5, 5, 0, 0]}
          maxBarSize={36}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

/* Weekday vs Weekend daily average comparison */
export function WeekdayWeekendElectricityChart({
  dayTypeAvg,
}: {
  dayTypeAvg: WeekdayWeekendDailyAvg;
}) {
  const data = [
    {
      label: `Weekdays (${dayTypeAvg.weekdayDays}d)`,
      avgKwh: dayTypeAvg.weekdayAvgDailyKwh ?? 0,
    },
    {
      label: `Weekends (${dayTypeAvg.weekendDays}d)`,
      avgKwh: dayTypeAvg.weekendAvgDailyKwh ?? 0,
    },
  ];

  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={data} margin={{ top: 8, right: 18, left: -6, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fill: 'var(--text-secondary)', fontSize: 11.5 }}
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
          formatter={(value) => [`${formatNumber(Number(value), 1)} kWh / day`, 'Daily Average']}
          contentStyle={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
            borderRadius: '8px',
            fontSize: '11.5px',
          }}
        />
        <Bar dataKey="avgKwh" name="Avg Daily kWh" fill="#D97706" radius={[6, 6, 0, 0]} maxBarSize={64} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/* Calendar heatmap of daily electricity consumption (2027) */
export function ElectricityCalendarHeatmap({
  daily,
}: {
  daily: DailyElectricityPoint[];
}) {
  const byDate = new Map(daily.map((d) => [d.date, d.consumptionKwh]));
  const values = daily.map((d) => d.consumptionKwh);
  const minVal = values.length > 0 ? Math.min(...values) : 0;
  const maxVal = values.length > 0 ? Math.max(...values) : 1;
  const span = Math.max(1e-6, maxVal - minVal);

  // Build 2027 grid (Jan 1 2027 is Friday -> offset 5 in Sun..Sat week)
  const weeks: Array<Array<{ date: string; value: number | null }>> = [];
  const startUtc = Date.UTC(2027, 0, 1);
  const firstDow = new Date(startUtc).getUTCDay();
  let currentWeek: Array<{ date: string; value: number | null }> = Array.from(
    { length: firstDow },
    () => ({ date: '', value: null }),
  );

  for (let i = 0; i < 365; i++) {
    const d = new Date(startUtc + i * 86_400_000);
    const iso = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    currentWeek.push({ date: iso, value: byDate.get(iso) ?? null });
    if (currentWeek.length === 7) {
      weeks.push(currentWeek);
      currentWeek = [];
    }
  }
  if (currentWeek.length > 0) {
    while (currentWeek.length < 7) {
      currentWeek.push({ date: '', value: null });
    }
    weeks.push(currentWeek);
  }

  const getColor = (value: number | null) => {
    if (value === null) return 'var(--bg-surface-subtle)';
    const ratio = (value - minVal) / span;
    if (ratio < 0.2) return '#FEF3C7';
    if (ratio < 0.4) return '#FCD34D';
    if (ratio < 0.6) return '#F59E0B';
    if (ratio < 0.8) return '#D97706';
    return '#92400E';
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-x-auto pb-2">
        <div
          className="inline-grid auto-cols-max grid-flow-col gap-[3px]"
          role="img"
          aria-label="2027 daily electricity consumption calendar heatmap"
        >
          {weeks.map((week, wIdx) => (
            <div key={wIdx} className="grid grid-rows-7 gap-[3px]">
              {week.map((cell, dIdx) => (
                <div
                  key={`${wIdx}-${dIdx}`}
                  className="h-3 w-3 rounded-[2px] border border-black/5 dark:border-white/5"
                  style={{
                    backgroundColor: cell.date ? getColor(cell.value) : 'transparent',
                    borderColor: cell.date ? undefined : 'transparent',
                  }}
                  title={
                    cell.date
                      ? cell.value !== null
                        ? `${cell.date}: ${formatNumber(cell.value, 1)} kWh`
                        : `${cell.date}: Filtered out / no data`
                      : undefined
                  }
                />
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
        <span>
          Range in selection:{' '}
          <strong className="text-[var(--text-secondary)] tabular-nums">
            {formatNumber(minVal, 0)}
          </strong>{' '}
          –{' '}
          <strong className="text-[var(--text-secondary)] tabular-nums">
            {formatNumber(maxVal, 0)} kWh/day
          </strong>
        </span>
        <div className="flex items-center gap-1.5">
          <span>Lower</span>
          {['#FEF3C7', '#FCD34D', '#F59E0B', '#D97706', '#92400E'].map((hex) => (
            <span
              key={hex}
              className="h-2.5 w-2.5 rounded-[2px] border border-black/10"
              style={{ backgroundColor: hex }}
            />
          ))}
          <span>Peak</span>
        </div>
      </div>
    </div>
  );
}
