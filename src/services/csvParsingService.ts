import Papa from 'papaparse';

export interface RawCsvParseResult {
  rows: Array<Record<string, string>>;
  fields: string[];
  parseErrors: Array<{ row?: number; code: string; message: string }>;
  hadBom: boolean;
  hadLeadingBlankLine: boolean;
  lineEndingStyle: 'CRLF' | 'LF' | 'MIXED' | 'NONE';
}

/**
 * Strips UTF-8 BOM and leading blank lines before parsing.
 * Preserves quoting, whitespace normalization, and CRLF handling via PapaParse.
 */
export function parseRawCsv(rawText: string): RawCsvParseResult {
  const hadBom = rawText.charCodeAt(0) === 0xfeff;
  const withoutBom = hadBom ? rawText.slice(1) : rawText;

  const crlfCount = (withoutBom.match(/\r\n/g) ?? []).length;
  const lfOnlyCount = (withoutBom.replace(/\r\n/g, '').match(/\n/g) ?? []).length;
  let lineEndingStyle: RawCsvParseResult['lineEndingStyle'] = 'NONE';
  if (crlfCount > 0 && lfOnlyCount > 0) lineEndingStyle = 'MIXED';
  else if (crlfCount > 0) lineEndingStyle = 'CRLF';
  else if (lfOnlyCount > 0) lineEndingStyle = 'LF';

  const hadLeadingBlankLine = /^(?:[ \t]*\r?\n)+/.test(withoutBom);
  const cleaned = withoutBom.replace(/^(?:[ \t]*\r?\n)+/, '');

  const parsed = Papa.parse<Record<string, string>>(cleaned, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (header) => header.trim(),
    transform: (value) => (typeof value === 'string' ? value.trim() : value),
  });

  const fields = (parsed.meta.fields ?? []).map((f) => f.trim()).filter(Boolean);

  return {
    rows: parsed.data,
    fields,
    parseErrors: parsed.errors.map((err) => ({
      row: err.row,
      code: err.code,
      message: err.message,
    })),
    hadBom,
    hadLeadingBlankLine,
    lineEndingStyle,
  };
}

/**
 * Strictly parses CSV boolean literals without converting "False" to true.
 */
export function parseStrictBoolean(value: string | undefined): boolean | null {
  if (value === undefined) return null;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'true') return true;
  if (normalized === 'false') return false;
  return null;
}

/**
 * Strictly parses a finite numeric literal. Rejects empty strings, NaN, and Infinity.
 */
export function parseStrictNumber(value: string | undefined): number | null {
  if (value === undefined) return null;
  const trimmed = value.trim();
  if (trimmed === '') return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return null;
  return num;
}

export interface IsoDateParts {
  iso: string;
  year: number;
  month: number;
  day: number;
}

/**
 * Timezone-safe YYYY-MM-DD parser that never constructs a UTC/local Date shift.
 */
export function parseIsoDateParts(value: string | undefined): IsoDateParts | null {
  if (value === undefined) return null;
  const trimmed = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  // Validate real calendar date using UTC constructor purely for day-of-month check
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  return { iso: trimmed, year, month, day };
}

/**
 * Generates all calendar dates in 2027 (non-leap year, 365 days) in YYYY-MM-DD format
 * without timezone drift.
 */
export function getAllDatesForYear(year: number): string[] {
  const dates: string[] = [];
  const start = Date.UTC(year, 0, 1);
  const end = Date.UTC(year + 1, 0, 1);
  const dayMs = 86_400_000;

  for (let ms = start; ms < end; ms += dayMs) {
    const d = new Date(ms);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    dates.push(`${y}-${m}-${day}`);
  }
  return dates;
}
