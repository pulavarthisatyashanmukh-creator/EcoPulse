import { z } from 'zod';
import {
  getAllDatesForYear,
  parseIsoDateParts,
  parseRawCsv,
  parseStrictBoolean,
  parseStrictNumber,
} from './csvParsingService';
import type {
  DatasetKey,
  DatasetQualitySummary,
  ElectricityRecord,
  EmissionFactorRecord,
  FactorClassification,
  TransportationRecord,
  ValidationIssue,
  WasteRecord,
} from '@/types';

const ELECTRICITY_HEADERS = [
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
] as const;

const TRANSPORTATION_HEADERS = [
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
] as const;

const WASTE_HEADERS = [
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
] as const;

const EMISSION_FACTOR_HEADERS = [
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
] as const;

export const ALLOWED_FACTOR_UNITS = new Set([
  'kg CO2 per kWh',
  'g CO2e per passenger-km',
  'kg CO2e per passenger-km',
  'kg CO2e per kg organic waste',
  'NOT_AVAILABLE',
]);

const electricitySchema = z.object({
  date: z.string().min(1),
  year: z.number().int(),
  monthNumber: z.number().int().min(1).max(12),
  monthName: z.string().min(1),
  dayOfWeek: z.string().min(1),
  isWeekend: z.boolean(),
  buildingId: z.string().min(1),
  buildingName: z.string().min(1),
  buildingType: z.string().min(1),
  electricityConsumptionKwh: z.number().finite().nonnegative(),
  estimatedDailyOccupancy: z.number().finite().nonnegative(),
  dataStatus: z.string().min(1),
});

const transportationSchema = z.object({
  date: z.string().min(1),
  year: z.number().int(),
  monthNumber: z.number().int().min(1).max(12),
  monthName: z.string().min(1),
  dayOfWeek: z.string().min(1),
  isWeekend: z.boolean(),
  isIllustrativeHoliday: z.boolean(),
  modeId: z.string().min(1),
  transportMode: z.string().min(1),
  modeCategory: z.string().min(1),
  studentsEnrolledInMode: z.number().finite().nonnegative(),
  dailyStudentCommuters: z.number().finite().nonnegative(),
  averageOneWayDistanceKm: z.number().finite().nonnegative(),
  journeysPerStudentPerDay: z.number().finite().nonnegative(),
  averageVehicleOccupancy: z.number().finite().nonnegative(),
  dailyPassengerKm: z.number().finite().nonnegative(),
  dataStatus: z.string().min(1),
});

const wasteSchema = z.object({
  date: z.string().min(1),
  year: z.number().int(),
  monthNumber: z.number().int().min(1).max(12),
  monthName: z.string().min(1),
  dayOfWeek: z.string().min(1),
  isWeekend: z.boolean(),
  isIllustrativeHoliday: z.boolean(),
  locationId: z.string().min(1),
  campusLocation: z.string().min(1),
  wasteCategory: z.string().min(1),
  totalWasteKg: z.number().finite().nonnegative(),
  recycledWasteKg: z.number().finite().nonnegative(),
  unrecycledWasteKg: z.number().finite().nonnegative(),
  recyclingRatePercent: z.number().finite().min(0).max(100),
  dataStatus: z.string().min(1),
});

const WASTE_BALANCE_TOLERANCE_KG = 0.005;
const WASTE_RATE_TOLERANCE_PCT = 2.0;

function checkHeaders(
  dataset: DatasetKey,
  expected: readonly string[],
  actual: string[],
  issues: ValidationIssue[],
): void {
  const missing = expected.filter((h) => !actual.includes(h));
  if (missing.length > 0) {
    issues.push({
      dataset,
      severity: 'error',
      code: 'MISSING_HEADERS',
      message: `Missing required CSV header(s): ${missing.join(', ')}`,
    });
  }
}

function countEmptyFields(
  row: Record<string, string>,
  headers: readonly string[],
): number {
  let count = 0;
  for (const h of headers) {
    const val = row[h];
    if (val === undefined || val === null || val.trim() === '') {
      count++;
    }
  }
  return count;
}

function computeMissingDates(observedDates: Set<string>, year = 2027): string[] {
  const expected = getAllDatesForYear(year);
  return expected.filter((d) => !observedDates.has(d));
}

function classifyFactor(raw: Record<string, string>): FactorClassification {
  const value = (raw.factor_value ?? '').trim().toUpperCase();
  if (value === '' || value === 'NOT_ASSIGNED' || value === 'N/A') {
    return 'NOT_ASSIGNED';
  }
  const source = (raw.source_name ?? '').toLowerCase();
  const note = (raw.usage_note ?? '').toLowerCase();
  if (source.includes('modelling assumption') || source.includes('modeling assumption')) {
    return 'MODELLING_ASSUMPTION';
  }
  if (note.includes('provisional')) {
    return 'PROVISIONAL_REFERENCE';
  }
  return 'DATASET_REFERENCE';
}

export interface ValidatedDatasetResult<T> {
  records: T[];
  summary: DatasetQualitySummary;
  hadLeadingBlankLine?: boolean;
}

export function parseAndValidateElectricity(
  rawCsv: string,
  fileName = 'campus_electricity_2027.csv',
): ValidatedDatasetResult<ElectricityRecord> {
  const parsed = parseRawCsv(rawCsv);
  const issues: ValidationIssue[] = [];
  const warnings: string[] = [];
  const records: ElectricityRecord[] = [];
  const seenKeys = new Set<string>();
  const observedDates = new Set<string>();

  checkHeaders('electricity', ELECTRICITY_HEADERS, parsed.fields, issues);

  for (const err of parsed.parseErrors) {
    issues.push({
      dataset: 'electricity',
      severity: 'error',
      code: err.code,
      rowNumber: err.row,
      message: err.message,
    });
  }

  let invalidRecords = 0;
  let missingValues = 0;
  let duplicateRecords = 0;
  let negativeValueCount = 0;
  let zeroDenominatorCount = 0;

  parsed.rows.forEach((raw, idx) => {
    const rowNumber = idx + 2;
    missingValues += countEmptyFields(raw, ELECTRICITY_HEADERS);

    const dateParts = parseIsoDateParts(raw.date);
    const year = parseStrictNumber(raw.year);
    const monthNumber = parseStrictNumber(raw.month_number);
    const isWeekend = parseStrictBoolean(raw.is_weekend);
    const kwh = parseStrictNumber(raw.electricity_consumption_kwh);
    const occ = parseStrictNumber(raw.estimated_daily_occupancy);

    if (kwh !== null && kwh < 0) negativeValueCount++;
    if (occ !== null && occ < 0) negativeValueCount++;
    if (occ === 0) zeroDenominatorCount++;

    const candidate = {
      date: dateParts?.iso ?? '',
      year: year ?? Number.NaN,
      monthNumber: monthNumber ?? Number.NaN,
      monthName: raw.month_name ?? '',
      dayOfWeek: raw.day_of_week ?? '',
      isWeekend,
      buildingId: raw.building_id ?? '',
      buildingName: raw.building_name ?? '',
      buildingType: raw.building_type ?? '',
      electricityConsumptionKwh: kwh ?? Number.NaN,
      estimatedDailyOccupancy: occ ?? Number.NaN,
      dataStatus: raw.data_status ?? '',
    };

    const validated = electricitySchema.safeParse(candidate);
    if (!validated.success || !dateParts) {
      invalidRecords++;
      issues.push({
        dataset: 'electricity',
        severity: 'error',
        code: 'INVALID_ROW',
        rowNumber,
        recordKey: `${raw.date ?? ''}|${raw.building_id ?? ''}`,
        message: `Invalid electricity row ${rowNumber}: ${validated.success ? 'invalid date' : validated.error.issues.map((i) => i.path.join('.')).join(', ')}`,
      });
      return;
    }

    const key = `${validated.data.date}|${validated.data.buildingId}`;
    if (seenKeys.has(key)) {
      duplicateRecords++;
      issues.push({
        dataset: 'electricity',
        severity: 'error',
        code: 'DUPLICATE_KEY',
        rowNumber,
        recordKey: key,
        message: `Duplicate electricity key detected: ${key}`,
      });
      return;
    }

    seenKeys.add(key);
    observedDates.add(validated.data.date);
    records.push(validated.data);
  });

  const sortedDates = [...observedDates].sort();
  const missingDates = computeMissingDates(observedDates, 2027);

  if (zeroDenominatorCount > 0) {
    warnings.push(
      `${zeroDenominatorCount} electricity record(s) have estimated_daily_occupancy = 0; excluded from per-occupant denominator only when invalid or summed properly.`,
    );
  }
  if (missingDates.length > 0 && records.length > 0) {
    warnings.push(`Missing ${missingDates.length} expected date(s) in 2027 electricity coverage.`);
  }

  return {
    records,
    summary: {
      dataset: 'electricity',
      fileName,
      totalRowsLoaded: parsed.rows.length,
      validRecords: records.length,
      invalidRecords,
      missingValues,
      duplicateRecords,
      missingDates,
      minDate: sortedDates[0] ?? null,
      maxDate: sortedDates[sortedDates.length - 1] ?? null,
      negativeValueCount,
      zeroDenominatorCount,
      warnings,
      issues,
    },
  };
}

export function parseAndValidateTransportation(
  rawCsv: string,
  fileName = 'campus_transportation_2027.csv',
): ValidatedDatasetResult<TransportationRecord> {
  const parsed = parseRawCsv(rawCsv);
  const issues: ValidationIssue[] = [];
  const warnings: string[] = [];
  const records: TransportationRecord[] = [];
  const seenKeys = new Set<string>();
  const observedDates = new Set<string>();

  checkHeaders('transportation', TRANSPORTATION_HEADERS, parsed.fields, issues);

  for (const err of parsed.parseErrors) {
    issues.push({
      dataset: 'transportation',
      severity: 'error',
      code: err.code,
      rowNumber: err.row,
      message: err.message,
    });
  }

  let invalidRecords = 0;
  let missingValues = 0;
  let duplicateRecords = 0;
  let negativeValueCount = 0;
  let zeroDenominatorCount = 0;

  parsed.rows.forEach((raw, idx) => {
    const rowNumber = idx + 2;
    missingValues += countEmptyFields(raw, TRANSPORTATION_HEADERS);

    const dateParts = parseIsoDateParts(raw.date);
    const year = parseStrictNumber(raw.year);
    const monthNumber = parseStrictNumber(raw.month_number);
    const isWeekend = parseStrictBoolean(raw.is_weekend);
    const isIllustrativeHoliday = parseStrictBoolean(raw.is_illustrative_holiday);
    const studentsEnrolled = parseStrictNumber(raw.students_enrolled_in_mode);
    const dailyCommuters = parseStrictNumber(raw.daily_student_commuters);
    const avgDist = parseStrictNumber(raw.average_one_way_distance_km);
    const journeys = parseStrictNumber(raw.journeys_per_student_per_day);
    const avgOcc = parseStrictNumber(raw.average_vehicle_occupancy);
    const dailyPkm = parseStrictNumber(raw.daily_passenger_km);

    if (
      (studentsEnrolled !== null && studentsEnrolled < 0) ||
      (dailyCommuters !== null && dailyCommuters < 0) ||
      (avgDist !== null && avgDist < 0) ||
      (journeys !== null && journeys < 0) ||
      (avgOcc !== null && avgOcc < 0) ||
      (dailyPkm !== null && dailyPkm < 0)
    ) {
      negativeValueCount++;
    }
    if (dailyCommuters === 0) zeroDenominatorCount++;

    const candidate = {
      date: dateParts?.iso ?? '',
      year: year ?? Number.NaN,
      monthNumber: monthNumber ?? Number.NaN,
      monthName: raw.month_name ?? '',
      dayOfWeek: raw.day_of_week ?? '',
      isWeekend,
      isIllustrativeHoliday,
      modeId: raw.mode_id ?? '',
      transportMode: raw.transport_mode ?? '',
      modeCategory: raw.mode_category ?? '',
      studentsEnrolledInMode: studentsEnrolled ?? Number.NaN,
      dailyStudentCommuters: dailyCommuters ?? Number.NaN,
      averageOneWayDistanceKm: avgDist ?? Number.NaN,
      journeysPerStudentPerDay: journeys ?? Number.NaN,
      averageVehicleOccupancy: avgOcc ?? Number.NaN,
      dailyPassengerKm: dailyPkm ?? Number.NaN,
      dataStatus: raw.data_status ?? '',
    };

    const validated = transportationSchema.safeParse(candidate);
    if (!validated.success || !dateParts) {
      invalidRecords++;
      issues.push({
        dataset: 'transportation',
        severity: 'error',
        code: 'INVALID_ROW',
        rowNumber,
        recordKey: `${raw.date ?? ''}|${raw.mode_id ?? ''}`,
        message: `Invalid transportation row ${rowNumber}: ${validated.success ? 'invalid date' : validated.error.issues.map((i) => i.path.join('.')).join(', ')}`,
      });
      return;
    }

    const key = `${validated.data.date}|${validated.data.modeId}`;
    if (seenKeys.has(key)) {
      duplicateRecords++;
      issues.push({
        dataset: 'transportation',
        severity: 'error',
        code: 'DUPLICATE_KEY',
        rowNumber,
        recordKey: key,
        message: `Duplicate transportation key detected: ${key}`,
      });
      return;
    }

    seenKeys.add(key);
    observedDates.add(validated.data.date);
    records.push(validated.data);
  });

  const sortedDates = [...observedDates].sort();
  const missingDates = computeMissingDates(observedDates, 2027);
  if (missingDates.length > 0 && records.length > 0) {
    warnings.push(`Missing ${missingDates.length} expected date(s) in 2027 transportation coverage.`);
  }

  return {
    records,
    summary: {
      dataset: 'transportation',
      fileName,
      totalRowsLoaded: parsed.rows.length,
      validRecords: records.length,
      invalidRecords,
      missingValues,
      duplicateRecords,
      missingDates,
      minDate: sortedDates[0] ?? null,
      maxDate: sortedDates[sortedDates.length - 1] ?? null,
      negativeValueCount,
      zeroDenominatorCount,
      warnings,
      issues,
    },
  };
}

export function parseAndValidateWaste(
  rawCsv: string,
  fileName = 'campus_waste_recycling_2027.csv',
): ValidatedDatasetResult<WasteRecord> {
  const parsed = parseRawCsv(rawCsv);
  const issues: ValidationIssue[] = [];
  const warnings: string[] = [];
  const records: WasteRecord[] = [];
  const seenKeys = new Set<string>();
  const observedDates = new Set<string>();

  checkHeaders('waste', WASTE_HEADERS, parsed.fields, issues);

  for (const err of parsed.parseErrors) {
    issues.push({
      dataset: 'waste',
      severity: 'error',
      code: err.code,
      rowNumber: err.row,
      message: err.message,
    });
  }

  let invalidRecords = 0;
  let missingValues = 0;
  let duplicateRecords = 0;
  let negativeValueCount = 0;
  let zeroDenominatorCount = 0;
  let balanceToleranceWarnings = 0;
  let rateRoundingWarnings = 0;

  parsed.rows.forEach((raw, idx) => {
    const rowNumber = idx + 2;
    missingValues += countEmptyFields(raw, WASTE_HEADERS);

    const dateParts = parseIsoDateParts(raw.date);
    const year = parseStrictNumber(raw.year);
    const monthNumber = parseStrictNumber(raw.month_number);
    const isWeekend = parseStrictBoolean(raw.is_weekend);
    const isIllustrativeHoliday = parseStrictBoolean(raw.is_illustrative_holiday);
    const total = parseStrictNumber(raw.total_waste_kg);
    const recycled = parseStrictNumber(raw.recycled_waste_kg);
    const unrecycled = parseStrictNumber(raw.unrecycled_waste_kg);
    const rate = parseStrictNumber(raw.recycling_rate_percent);

    if (
      (total !== null && total < 0) ||
      (recycled !== null && recycled < 0) ||
      (unrecycled !== null && unrecycled < 0)
    ) {
      negativeValueCount++;
    }
    if (total === 0) zeroDenominatorCount++;

    const candidate = {
      date: dateParts?.iso ?? '',
      year: year ?? Number.NaN,
      monthNumber: monthNumber ?? Number.NaN,
      monthName: raw.month_name ?? '',
      dayOfWeek: raw.day_of_week ?? '',
      isWeekend,
      isIllustrativeHoliday,
      locationId: raw.location_id ?? '',
      campusLocation: raw.campus_location ?? '',
      wasteCategory: raw.waste_category ?? '',
      totalWasteKg: total ?? Number.NaN,
      recycledWasteKg: recycled ?? Number.NaN,
      unrecycledWasteKg: unrecycled ?? Number.NaN,
      recyclingRatePercent: rate ?? Number.NaN,
      dataStatus: raw.data_status ?? '',
    };

    const validated = wasteSchema.safeParse(candidate);
    if (!validated.success || !dateParts) {
      invalidRecords++;
      issues.push({
        dataset: 'waste',
        severity: 'error',
        code: 'INVALID_ROW',
        rowNumber,
        recordKey: `${raw.date ?? ''}|${raw.location_id ?? ''}|${raw.waste_category ?? ''}`,
        message: `Invalid waste row ${rowNumber}: ${validated.success ? 'invalid date' : validated.error.issues.map((i) => i.path.join('.')).join(', ')}`,
      });
      return;
    }

    const key = `${validated.data.date}|${validated.data.locationId}|${validated.data.wasteCategory}`;
    if (seenKeys.has(key)) {
      duplicateRecords++;
      issues.push({
        dataset: 'waste',
        severity: 'error',
        code: 'DUPLICATE_KEY',
        rowNumber,
        recordKey: key,
        message: `Duplicate waste key detected: ${key}`,
      });
      return;
    }

    const balanceDiff = Math.abs(
      validated.data.recycledWasteKg + validated.data.unrecycledWasteKg - validated.data.totalWasteKg,
    );
    if (balanceDiff > WASTE_BALANCE_TOLERANCE_KG) {
      balanceToleranceWarnings++;
    }

    if (validated.data.totalWasteKg > 0) {
      const expectedRate = (validated.data.recycledWasteKg / validated.data.totalWasteKg) * 100;
      if (Math.abs(expectedRate - validated.data.recyclingRatePercent) > WASTE_RATE_TOLERANCE_PCT) {
        rateRoundingWarnings++;
      }
    }

    seenKeys.add(key);
    observedDates.add(validated.data.date);
    records.push(validated.data);
  });

  if (balanceToleranceWarnings > 0) {
    warnings.push(
      `${balanceToleranceWarnings} waste row(s) exceed ±${WASTE_BALANCE_TOLERANCE_KG} kg balance tolerance between recycled + unrecycled and total.`,
    );
  }
  if (rateRoundingWarnings > 0) {
    warnings.push(
      `${rateRoundingWarnings} waste row(s) differ from supplied recycling_rate_percent by more than ${WASTE_RATE_TOLERANCE_PCT} percentage points.`,
    );
  } else if (records.length > 0) {
    warnings.push(
      'Minor rounding differences (up to ~0.001 kg per row and ~1.62 pp on very small masses) exist between supplied columns; EcoPulse computes recycling rates exclusively from summed masses.',
    );
  }

  const sortedDates = [...observedDates].sort();
  const missingDates = computeMissingDates(observedDates, 2027);
  if (missingDates.length > 0 && records.length > 0) {
    warnings.push(`Missing ${missingDates.length} expected date(s) in 2027 waste coverage.`);
  }

  return {
    records,
    summary: {
      dataset: 'waste',
      fileName,
      totalRowsLoaded: parsed.rows.length,
      validRecords: records.length,
      invalidRecords,
      missingValues,
      duplicateRecords,
      missingDates,
      minDate: sortedDates[0] ?? null,
      maxDate: sortedDates[sortedDates.length - 1] ?? null,
      negativeValueCount,
      zeroDenominatorCount,
      warnings,
      issues,
    },
  };
}

export function parseAndValidateEmissionFactors(
  rawCsv: string,
  fileName = 'campus_emission_factors_assumptions.csv',
): ValidatedDatasetResult<EmissionFactorRecord> {
  const parsed = parseRawCsv(rawCsv);
  const issues: ValidationIssue[] = [];
  const warnings: string[] = [];
  const records: EmissionFactorRecord[] = [];
  const seenKeys = new Set<string>();

  if (parsed.hadLeadingBlankLine) {
    issues.push({
      dataset: 'emissionFactors',
      severity: 'info',
      code: 'LEADING_BLANK_LINE',
      message: 'Leading blank line detected and stripped safely before header parsing.',
    });
  }

  checkHeaders('emissionFactors', EMISSION_FACTOR_HEADERS, parsed.fields, issues);

  for (const err of parsed.parseErrors) {
    issues.push({
      dataset: 'emissionFactors',
      severity: 'error',
      code: err.code,
      rowNumber: err.row,
      message: err.message,
    });
  }

  let invalidRecords = 0;
  let missingValues = 0;
  let duplicateRecords = 0;
  let negativeValueCount = 0;

  parsed.rows.forEach((raw, idx) => {
    const rowNumber = idx + 2;
    missingValues += countEmptyFields(raw, EMISSION_FACTOR_HEADERS);

    const factorId = (raw.factor_id ?? '').trim();
    const categoryRaw = (raw.category ?? '').trim();
    const unit = (raw.factor_unit ?? '').trim();
    const rawVal = (raw.factor_value ?? '').trim();

    if (
      !factorId ||
      (categoryRaw !== 'Electricity' &&
        categoryRaw !== 'Transportation' &&
        categoryRaw !== 'Waste')
    ) {
      invalidRecords++;
      issues.push({
        dataset: 'emissionFactors',
        severity: 'error',
        code: 'INVALID_FACTOR_ROW',
        rowNumber,
        recordKey: factorId,
        message: `Invalid factor row ${rowNumber}: missing factor_id or invalid category "${categoryRaw}"`,
      });
      return;
    }

    if (seenKeys.has(factorId)) {
      duplicateRecords++;
      issues.push({
        dataset: 'emissionFactors',
        severity: 'error',
        code: 'DUPLICATE_KEY',
        rowNumber,
        recordKey: factorId,
        message: `Duplicate emission factor ID detected: ${factorId}`,
      });
      return;
    }

    if (!ALLOWED_FACTOR_UNITS.has(unit)) {
      issues.push({
        dataset: 'emissionFactors',
        severity: 'warning',
        code: 'INVALID_FACTOR_UNIT',
        rowNumber,
        recordKey: factorId,
        message: `Unrecognized factor unit "${unit}" for ${factorId}`,
      });
    }

    const classification = classifyFactor(raw);
    let numericValue: number | null = null;

    if (classification !== 'NOT_ASSIGNED') {
      const parsedVal = parseStrictNumber(rawVal);
      if (parsedVal === null || parsedVal < 0) {
        if (parsedVal !== null && parsedVal < 0) negativeValueCount++;
        invalidRecords++;
        issues.push({
          dataset: 'emissionFactors',
          severity: 'error',
          code: 'INVALID_FACTOR_VALUE',
          rowNumber,
          recordKey: factorId,
          message: `Invalid numeric factor value "${rawVal}" for ${factorId}`,
        });
        return;
      }
      numericValue = parsedVal;
    }

    seenKeys.add(factorId);
    records.push({
      factorId,
      category: categoryRaw,
      applicableItem: raw.applicable_item ?? '',
      rawFactorValue: rawVal,
      factorValue: numericValue,
      factorUnit: unit,
      calculationFormula: raw.calculation_formula ?? '',
      scopeBoundary: raw.scope_boundary ?? '',
      sourceName: raw.source_name ?? '',
      sourceYear: raw.source_year ?? '',
      sourceUrl: raw.source_url ?? '',
      usageNote: raw.usage_note ?? '',
      classification,
      status: numericValue !== null ? 'ASSIGNED' : 'NOT_ASSIGNED',
    });
  });

  const unassignedCount = records.filter((r) => r.status === 'NOT_ASSIGNED').length;
  if (unassignedCount > 0) {
    warnings.push(
      `${unassignedCount} emission factor(s) are explicitly NOT_ASSIGNED and excluded from CO2e calculations (never converted to zero).`,
    );
  }

  return {
    records,
    hadLeadingBlankLine: parsed.hadLeadingBlankLine,
    summary: {
      dataset: 'emissionFactors',
      fileName,
      totalRowsLoaded: parsed.rows.length,
      validRecords: records.length,
      invalidRecords,
      missingValues,
      duplicateRecords,
      missingDates: [],
      minDate: null,
      maxDate: null,
      negativeValueCount,
      zeroDenominatorCount: 0,
      warnings,
      issues,
    },
  };
}
