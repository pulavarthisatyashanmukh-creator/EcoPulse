import type { DatasetKey } from '@/types';

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * Neutralizes spreadsheet formula injection (CSV Injection / CWE-1236)
 * by prefixing cells beginning with =, +, -, @, tab, or CR with an apostrophe.
 */
export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (FORMULA_PREFIX_RE.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function serializeToSafeCsv(
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<unknown>>,
): string {
  const headerLine = headers.map((h) => sanitizeCsvCell(h)).join(',');
  const dataLines = rows.map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(','));
  return [headerLine, ...dataLines].join('\r\n');
}

export function triggerTextDownload(
  content: string,
  fileName: string,
  mimeType = 'text/csv;charset=utf-8;',
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const DATASET_CSV_TEMPLATES: Record<DatasetKey, string> = {
  electricity: serializeToSafeCsv(
    [
      'date',
      'year',
      'month_number',
      'month_name',
      'day_of_week',
      'is_weekend',
      'building_id',
      'building_name',
      'building_type',
      'electricity_consumption_kwh',
      'estimated_daily_occupancy',
      'data_status',
    ],
    [
      [
        '2027-01-01',
        2027,
        1,
        'January',
        'Friday',
        'False',
        'B01',
        'Academic Block A',
        'Academic',
        496.9,
        355,
        'CUSTOM_UPLOAD',
      ],
    ],
  ),
  transportation: serializeToSafeCsv(
    [
      'date',
      'year',
      'month_number',
      'month_name',
      'day_of_week',
      'is_weekend',
      'is_illustrative_holiday',
      'mode_id',
      'transport_mode',
      'mode_category',
      'students_enrolled_in_mode',
      'daily_student_commuters',
      'average_one_way_distance_km',
      'journeys_per_student_per_day',
      'average_vehicle_occupancy',
      'daily_passenger_km',
      'data_status',
    ],
    [
      [
        '2027-01-01',
        2027,
        1,
        'January',
        'Friday',
        'False',
        'False',
        'M01',
        'College Bus',
        'Motorised - shared',
        650,
        548,
        10.93,
        2,
        35.0,
        11980.03,
        'CUSTOM_UPLOAD',
      ],
    ],
  ),
  waste: serializeToSafeCsv(
    [
      'date',
      'year',
      'month_number',
      'month_name',
      'day_of_week',
      'is_weekend',
      'is_illustrative_holiday',
      'location_id',
      'campus_location',
      'waste_category',
      'total_waste_kg',
      'recycled_waste_kg',
      'unrecycled_waste_kg',
      'recycling_rate_percent',
      'data_status',
    ],
    [
      [
        '2027-01-01',
        2027,
        1,
        'January',
        'Friday',
        'False',
        'False',
        'W01',
        'Academic Block A',
        'Paper',
        1.312,
        0.984,
        0.328,
        74.98,
        'CUSTOM_UPLOAD',
      ],
    ],
  ),
  emissionFactors: serializeToSafeCsv(
    [
      'factor_id',
      'category',
      'applicable_item',
      'factor_value',
      'factor_unit',
      'calculation_formula',
      'scope_boundary',
      'source_name',
      'source_year',
      'source_url',
      'usage_note',
    ],
    [
      [
        'EF001',
        'Electricity',
        'Campus electricity consumption',
        0.675,
        'kg CO2 per kWh',
        'electricity_kwh * 0.675',
        'Grid electricity CO2 emission factor',
        'User custom reference',
        '2027',
        '',
        'Custom uploaded factor example',
      ],
    ],
  ),
};
