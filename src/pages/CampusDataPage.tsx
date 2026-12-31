import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bus,
  CheckCircle2,
  Database,
  Download,
  Eye,
  FileSpreadsheet,
  FlaskConical,
  Recycle,
  RotateCcw,
  Search,
  ShieldCheck,
  Table2,
  UploadCloud,
  Zap,
} from 'lucide-react';
import { Badge, ErrorState, LoadingState } from '@/components';
import {
  parseAndValidateElectricity,
  parseAndValidateEmissionFactors,
  parseAndValidateTransportation,
  parseAndValidateWaste,
} from '@/services';
import { useEcoPulseStore } from '@/store';
import type { DatasetKey, DatasetQualitySummary } from '@/types';
import {
  DATASET_CSV_TEMPLATES,
  cn,
  formatNumber,
  serializeToSafeCsv,
  triggerTextDownload,
} from '@/utils';

type CampusDataTab = 'overview' | 'explorer' | 'import' | 'quality';

const TABS: Array<{ id: CampusDataTab; label: string; icon: typeof Database }> = [
  { id: 'overview', label: 'Dataset Overview', icon: Database },
  { id: 'explorer', label: 'Data Explorer', icon: Table2 },
  { id: 'import', label: 'Import Data', icon: UploadCloud },
  { id: 'quality', label: 'Data Quality', icon: ShieldCheck },
];

const DATASET_META: Record<
  DatasetKey,
  { title: string; columnsCount: number; icon: typeof Zap; color: string }
> = {
  electricity: {
    title: 'Electricity Consumption',
    columnsCount: 12,
    icon: Zap,
    color: 'text-domain-electricity',
  },
  transportation: {
    title: 'Student Transportation',
    columnsCount: 17,
    icon: Bus,
    color: 'text-domain-transport',
  },
  waste: {
    title: 'Waste & Recycling',
    columnsCount: 15,
    icon: Recycle,
    color: 'text-domain-recycling',
  },
  emissionFactors: {
    title: 'Emission Factors & Assumptions',
    columnsCount: 11,
    icon: FlaskConical,
    color: 'text-eco-primary dark:text-eco-accent',
  },
};

export function CampusDataPage() {
  const [activeTab, setActiveTab] = useState<CampusDataTab>('overview');
  const [explorerDataset, setExplorerDataset] = useState<DatasetKey>('electricity');
  const [searchQuery, setSearchQuery] = useState('');
  const [showRawHeaders, setShowRawHeaders] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  // Import state
  const [importKey, setImportKey] = useState<DatasetKey>('electricity');
  const [pendingFileName, setPendingFileName] = useState('');
  const [pendingRawCsv, setPendingRawCsv] = useState('');
  const [pendingSummary, setPendingSummary] = useState<DatasetQualitySummary | null>(null);
  const [importFeedback, setImportFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadPhase = useEcoPulseStore((s) => s.loadPhase);
  const loadError = useEcoPulseStore((s) => s.loadError);
  const bundle = useEcoPulseStore((s) => s.bundle);
  const datasetSources = useEcoPulseStore((s) => s.datasetSources);
  const datasetVersion = useEcoPulseStore((s) => s.datasetVersion);
  const storageWarning = useEcoPulseStore((s) => s.storageWarning);
  const ensureDataLoaded = useEcoPulseStore((s) => s.ensureDataLoaded);
  const importValidatedDataset = useEcoPulseStore((s) => s.importValidatedDataset);
  const restoreDemoDatasets = useEcoPulseStore((s) => s.restoreDemoDatasets);

  const activeRows = useMemo(() => {
    if (!bundle) return { headers: [] as Array<{ key: string; label: string }>, rows: [] as Array<Record<string, string | number | boolean | null>> };

    if (explorerDataset === 'electricity') {
      return {
        headers: [
          { key: 'date', label: 'Date' },
          { key: 'buildingId', label: 'Building ID' },
          { key: 'buildingName', label: 'Building Name' },
          { key: 'buildingType', label: 'Type' },
          { key: 'electricityConsumptionKwh', label: 'Consumption (kWh)' },
          { key: 'estimatedDailyOccupancy', label: 'Est. Occupancy' },
          { key: 'isWeekend', label: 'Weekend' },
        ],
        rows: bundle.electricity as unknown as Array<Record<string, string | number | boolean | null>>,
      };
    }
    if (explorerDataset === 'transportation') {
      return {
        headers: [
          { key: 'date', label: 'Date' },
          { key: 'modeId', label: 'Mode ID' },
          { key: 'transportMode', label: 'Mode' },
          { key: 'modeCategory', label: 'Category' },
          { key: 'dailyStudentCommuters', label: 'Commuters' },
          { key: 'averageOneWayDistanceKm', label: 'One-Way Dist (km)' },
          { key: 'dailyPassengerKm', label: 'Passenger-km' },
        ],
        rows: bundle.transportation as unknown as Array<Record<string, string | number | boolean | null>>,
      };
    }
    if (explorerDataset === 'waste') {
      return {
        headers: [
          { key: 'date', label: 'Date' },
          { key: 'locationId', label: 'Loc ID' },
          { key: 'campusLocation', label: 'Location' },
          { key: 'wasteCategory', label: 'Category' },
          { key: 'totalWasteKg', label: 'Total (kg)' },
          { key: 'recycledWasteKg', label: 'Recycled (kg)' },
          { key: 'unrecycledWasteKg', label: 'Unrecycled (kg)' },
        ],
        rows: bundle.waste as unknown as Array<Record<string, string | number | boolean | null>>,
      };
    }
    return {
      headers: [
        { key: 'factorId', label: 'Factor ID' },
        { key: 'category', label: 'Category' },
        { key: 'applicableItem', label: 'Item' },
        { key: 'rawFactorValue', label: 'Value' },
        { key: 'factorUnit', label: 'Unit' },
        { key: 'classification', label: 'Status' },
        { key: 'sourceName', label: 'Source' },
      ],
      rows: bundle.emissionFactors as unknown as Array<Record<string, string | number | boolean | null>>,
    };
  }, [bundle, explorerDataset]);

  const filteredAndSortedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? activeRows.rows.filter((r) =>
          activeRows.headers.some((h) => String(r[h.key] ?? '').toLowerCase().includes(q)),
        )
      : activeRows.rows;

    if (!sortCol) return filtered;
    const sorted = [...filtered].sort((a, b) => {
      const av = a[sortCol];
      const bv = b[sortCol];
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortDir === 'asc' ? av - bv : bv - av;
      }
      return sortDir === 'asc'
        ? String(av ?? '').localeCompare(String(bv ?? ''))
        : String(bv ?? '').localeCompare(String(av ?? ''));
    });
    return sorted;
  }, [activeRows, searchQuery, sortCol, sortDir]);

  if (loadPhase === 'idle' || loadPhase === 'loading') {
    return (
      <section className="surface-card rounded-xl p-6">
        <LoadingState title="Loading Campus Data Management Center…" />
      </section>
    );
  }

  if (loadPhase === 'error' || !bundle) {
    return (
      <section className="surface-card rounded-xl p-6">
        <ErrorState
          title="Campus Data unavailable"
          description={loadError ?? 'Could not load 2027 CSV datasets.'}
          onAction={() => void ensureDataLoaded(true)}
        />
      </section>
    );
  }

  const qr = bundle.qualityReport;
  const totalPages = Math.max(1, Math.ceil(filteredAndSortedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = filteredAndSortedRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const uniqueBuildings = new Set(bundle.electricity.map((r) => r.buildingId)).size;
  const uniqueModes = new Set(bundle.transportation.map((r) => r.modeId)).size;
  const uniqueCategories = new Set(bundle.waste.map((r) => r.wasteCategory)).size;
  const totalActivityRecords =
    bundle.electricity.length + bundle.transportation.length + bundle.waste.length;

  const handleDownloadActiveCsv = (key: DatasetKey) => {
    if (key === 'electricity') {
      const csv = serializeToSafeCsv(
        ['date', 'building_id', 'building_name', 'building_type', 'electricity_consumption_kwh', 'estimated_daily_occupancy', 'is_weekend'],
        bundle.electricity.map((r) => [r.date, r.buildingId, r.buildingName, r.buildingType, r.electricityConsumptionKwh, r.estimatedDailyOccupancy, r.isWeekend]),
      );
      triggerTextDownload(csv, 'ecopulse_electricity_export.csv');
    } else if (key === 'transportation') {
      const csv = serializeToSafeCsv(
        ['date', 'mode_id', 'transport_mode', 'mode_category', 'daily_student_commuters', 'average_one_way_distance_km', 'daily_passenger_km'],
        bundle.transportation.map((r) => [r.date, r.modeId, r.transportMode, r.modeCategory, r.dailyStudentCommuters, r.averageOneWayDistanceKm, r.dailyPassengerKm]),
      );
      triggerTextDownload(csv, 'ecopulse_transportation_export.csv');
    } else if (key === 'waste') {
      const csv = serializeToSafeCsv(
        ['date', 'location_id', 'campus_location', 'waste_category', 'total_waste_kg', 'recycled_waste_kg', 'unrecycled_waste_kg'],
        bundle.waste.map((r) => [r.date, r.locationId, r.campusLocation, r.wasteCategory, r.totalWasteKg, r.recycledWasteKg, r.unrecycledWasteKg]),
      );
      triggerTextDownload(csv, 'ecopulse_waste_export.csv');
    } else {
      const csv = serializeToSafeCsv(
        ['factor_id', 'category', 'applicable_item', 'factor_value', 'factor_unit', 'scope_boundary', 'source_name', 'source_year'],
        bundle.emissionFactors.map((r) => [r.factorId, r.category, r.applicableItem, r.rawFactorValue, r.factorUnit, r.scopeBoundary, r.sourceName, r.sourceYear]),
      );
      triggerTextDownload(csv, 'ecopulse_emission_factors_export.csv');
    }
  };

  const handleDownloadQualityReport = () => {
    const allIssues = [
      ...qr.datasets.electricity.issues,
      ...qr.datasets.transportation.issues,
      ...qr.datasets.waste.issues,
      ...qr.datasets.emissionFactors.issues,
    ];
    const csv = serializeToSafeCsv(
      ['dataset', 'severity', 'code', 'row_or_key', 'message'],
      allIssues.map((i) => [i.dataset, i.severity, i.code, i.recordKey ?? i.rowNumber ?? '', i.message]),
    );
    triggerTextDownload(csv, 'ecopulse_data_quality_report.csv');
  };

  const handleFileUpload = async (file: File) => {
    setImportFeedback(null);
    const text = await file.text();
    setPendingFileName(file.name);
    setPendingRawCsv(text);

    if (importKey === 'electricity') {
      setPendingSummary(parseAndValidateElectricity(text, file.name).summary);
    } else if (importKey === 'transportation') {
      setPendingSummary(parseAndValidateTransportation(text, file.name).summary);
    } else if (importKey === 'waste') {
      setPendingSummary(parseAndValidateWaste(text, file.name).summary);
    } else {
      setPendingSummary(parseAndValidateEmissionFactors(text, file.name).summary);
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingRawCsv || !pendingSummary) return;
    const outcome = await importValidatedDataset(importKey, pendingRawCsv, pendingFileName);
    if (outcome.ok) {
      setImportFeedback({
        type: 'ok',
        text: `Imported ${outcome.summary.validRecords} validated row(s) from ${pendingFileName}. Dataset version updated to v${datasetVersion + 1}.`,
      });
      setPendingRawCsv('');
      setPendingSummary(null);
      setPendingFileName('');
    } else {
      setImportFeedback({
        type: 'err',
        text: outcome.errorMessage ?? 'Import rejected due to validation errors.',
      });
    }
  };

  const hasCustomDataset = Object.values(datasetSources).some((s) => s === 'custom');

  return (
    <div className="space-y-6">
      {storageWarning && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{storageWarning}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-xl p-2">
        <div role="tablist" aria-label="Campus data management tabs" className="flex flex-wrap gap-1">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(t.id)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors',
                  active
                    ? 'bg-eco-primary text-white dark:bg-eco-accent dark:text-slate-950'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-subtle)]',
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 px-2">
          <Badge variant={hasCustomDataset ? 'amber' : 'emerald'}>
            v{datasetVersion} · {hasCustomDataset ? 'Custom Active' : 'Demo 2027'}
          </Badge>
          {hasCustomDataset && (
            <button
              type="button"
              onClick={() => void restoreDemoDatasets()}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium hover:bg-[var(--bg-surface-subtle)]"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Restore Demo
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: DATASET OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: 'Activity Records', value: formatNumber(totalActivityRecords, 0) },
              { label: 'Buildings', value: uniqueBuildings },
              { label: 'Commute Modes', value: uniqueModes },
              { label: 'Waste Categories', value: uniqueCategories },
              { label: 'Student Pop.', value: qr.validatedEnrolledPopulation !== null ? formatNumber(qr.validatedEnrolledPopulation, 0) : 'N/A' },
              { label: 'Data Status', value: hasCustomDataset ? 'Mixed / Custom' : 'Synthetic Demo' },
            ].map((s) => (
              <div key={s.label} className="surface-card rounded-xl p-3.5">
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {s.label}
                </p>
                <p className="mt-1 font-display text-lg font-bold text-[var(--text-primary)] tabular-nums">
                  {s.value}
                </p>
              </div>
            ))}
          </section>

          <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {(['electricity', 'transportation', 'waste', 'emissionFactors'] as DatasetKey[]).map(
              (key) => {
                const ds = qr.datasets[key];
                const meta = DATASET_META[key];
                const Icon = meta.icon;
                const isCustom = datasetSources[key] === 'custom';
                return (
                  <article key={key} className="surface-card rounded-xl p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className={cn('flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]', meta.color)}>
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <div>
                          <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
                            {meta.title}
                          </h2>
                          <p className="font-mono text-[11px] text-[var(--text-muted)]">
                            {ds.fileName}
                          </p>
                        </div>
                      </div>
                      <Badge variant={ds.invalidRecords === 0 && ds.duplicateRecords === 0 ? 'emerald' : 'danger'}>
                        {ds.invalidRecords === 0 && ds.duplicateRecords === 0 ? 'Valid' : 'Invalid'}
                      </Badge>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-y-2 text-[11.5px] text-[var(--text-muted)]">
                      <span>Rows: <strong className="text-[var(--text-primary)] tabular-nums">{formatNumber(ds.validRecords, 0)}</strong></span>
                      <span>Columns: <strong className="text-[var(--text-primary)] tabular-nums">{meta.columnsCount}</strong></span>
                      <span>Source: <strong className="text-[var(--text-primary)]">{isCustom ? 'Custom Upload' : 'Bundled Demo'}</strong></span>
                      <span>Range: <strong className="text-[var(--text-primary)]">{ds.minDate ? `${ds.minDate} – ${ds.maxDate}` : 'Reference'}</strong></span>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          setExplorerDataset(key);
                          setPage(1);
                          setSortCol(null);
                          setActiveTab('explorer');
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-eco-primary px-3 text-xs font-semibold text-white hover:bg-eco-primary-hover"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        View Data
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadActiveCsv(key)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3 text-xs font-medium hover:bg-[var(--bg-surface-subtle)]"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Download CSV
                      </button>
                    </div>
                  </article>
                );
              },
            )}
          </section>
        </div>
      )}

      {/* TAB 2: DATA EXPLORER (Paginated — safe for 17,520 waste rows) */}
      {activeTab === 'explorer' && (
        <section className="surface-card rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Choose dataset to inspect"
                value={explorerDataset}
                onChange={(e) => {
                  setExplorerDataset(e.target.value as DatasetKey);
                  setPage(1);
                  setSortCol(null);
                }}
                className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium"
              >
                <option value="electricity">Electricity ({bundle.electricity.length})</option>
                <option value="transportation">Transportation ({bundle.transportation.length})</option>
                <option value="waste">Waste & Recycling ({bundle.waste.length})</option>
                <option value="emissionFactors">Emission Factors ({bundle.emissionFactors.length})</option>
              </select>

              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                <input
                  type="search"
                  placeholder="Search records…"
                  aria-label="Search dataset records"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-8 pr-3 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                <input
                  type="checkbox"
                  checked={showRawHeaders}
                  onChange={(e) => setShowRawHeaders(e.target.checked)}
                  className="h-3.5 w-3.5 accent-eco-primary"
                />
                Raw keys
              </label>

              <select
                aria-label="Rows per page"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs tabular-nums"
              >
                <option value={10}>10 / page</option>
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
              </select>
            </div>
          </div>

          <div className="mt-4 max-h-[500px] overflow-auto rounded-lg border border-[var(--border-subtle)]">
            <table className="w-full min-w-[760px] border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 bg-[var(--bg-surface-subtle)]">
                <tr>
                  {activeRows.headers.map((h) => (
                    <th
                      key={h.key}
                      className="border-b border-[var(--border-subtle)] px-3 py-2.5 text-[11px] font-semibold text-[var(--text-muted)]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (sortCol === h.key) {
                            setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
                          } else {
                            setSortCol(h.key);
                            setSortDir('asc');
                          }
                        }}
                        className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                      >
                        {showRawHeaders ? h.key : h.label}
                        {sortCol === h.key && (sortDir === 'asc' ? ' ↑' : ' ↓')}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {pageRows.length === 0 ? (
                  <tr>
                    <td colSpan={activeRows.headers.length} className="px-4 py-8 text-center text-[var(--text-muted)]">
                      No matching records found.
                    </td>
                  </tr>
                ) : (
                  pageRows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-[var(--bg-surface-subtle)]/40">
                      {activeRows.headers.map((h) => (
                        <td key={h.key} className="px-3 py-2 tabular-nums whitespace-nowrap text-[var(--text-secondary)]">
                          {String(row[h.key] ?? '—')}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
            <span className="tabular-nums">
              Showing {pageRows.length} of {formatNumber(filteredAndSortedRows.length, 0)} records · Page {safePage} / {totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded border border-[var(--border-subtle)] px-2.5 py-1 disabled:opacity-40"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded border border-[var(--border-subtle)] px-2.5 py-1 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </section>
      )}

      {/* TAB 3: IMPORT DATA */}
      {activeTab === 'import' && (
        <section className="surface-card space-y-5 rounded-xl p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-[15px] font-bold text-[var(--text-primary)]">
                Custom CSV Import (Validated · Stored in IndexedDB)
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Original bundled 2027 datasets remain immutable. Failed validations never overwrite active data.
              </p>
            </div>

            <button
              type="button"
              onClick={() => triggerTextDownload(DATASET_CSV_TEMPLATES[importKey], `template_${importKey}_2027.csv`)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3 text-xs font-medium hover:bg-[var(--bg-surface-subtle)]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
              Download Template
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="import-dataset-type" className="block text-xs font-semibold text-[var(--text-secondary)]">
                1. Select Dataset Schema
              </label>
              <select
                id="import-dataset-type"
                value={importKey}
                onChange={(e) => {
                  setImportKey(e.target.value as DatasetKey);
                  setPendingSummary(null);
                  setPendingRawCsv('');
                  setImportFeedback(null);
                }}
                className="mt-1.5 h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs"
              >
                <option value="electricity">Electricity Consumption (campus_electricity_2027.csv)</option>
                <option value="transportation">Transportation (campus_transportation_2027.csv)</option>
                <option value="waste">Waste & Recycling (campus_waste_recycling_2027.csv)</option>
                <option value="emissionFactors">Emission Factors (campus_emission_factors_assumptions.csv)</option>
              </select>
            </div>

            <div>
              <label htmlFor="import-csv-file" className="block text-xs font-semibold text-[var(--text-secondary)]">
                2. Upload CSV File
              </label>
              <input
                id="import-csv-file"
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleFileUpload(file);
                }}
                className="mt-1.5 block w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs"
              />
            </div>
          </div>

          {importFeedback && (
            <div
              className={cn(
                'rounded-lg border px-4 py-3 text-xs',
                importFeedback.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                  : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200',
              )}
            >
              {importFeedback.text}
            </div>
          )}

          {pendingSummary && (
            <div className="space-y-4 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)]/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  Validation Report: {pendingSummary.fileName}
                </h3>
                <Badge
                  variant={
                    pendingSummary.invalidRecords === 0 && pendingSummary.duplicateRecords === 0
                      ? 'emerald'
                      : 'danger'
                  }
                >
                  {pendingSummary.invalidRecords === 0 && pendingSummary.duplicateRecords === 0
                    ? 'Ready to Import'
                    : 'Validation Failed — Import Blocked'}
                </Badge>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div>Total rows: <strong className="tabular-nums">{pendingSummary.totalRowsLoaded}</strong></div>
                <div>Valid: <strong className="text-domain-recycling tabular-nums">{pendingSummary.validRecords}</strong></div>
                <div>Invalid: <strong className="text-rose-600 tabular-nums">{pendingSummary.invalidRecords}</strong></div>
                <div>Duplicates: <strong className="text-rose-600 tabular-nums">{pendingSummary.duplicateRecords}</strong></div>
              </div>

              {pendingSummary.issues.length > 0 && (
                <ul className="max-h-40 space-y-1 overflow-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-[11px]">
                  {pendingSummary.issues.slice(0, 30).map((issue, idx) => (
                    <li key={idx} className="text-[var(--text-secondary)]">
                      <strong className={issue.severity === 'error' ? 'text-rose-600' : 'text-amber-600'}>
                        [{issue.severity.toUpperCase()}]
                      </strong>{' '}
                      {issue.message}
                    </li>
                  ))}
                </ul>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPendingSummary(null);
                    setPendingRawCsv('');
                  }}
                  className="rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    pendingSummary.invalidRecords > 0 ||
                    pendingSummary.duplicateRecords > 0 ||
                    pendingSummary.validRecords === 0
                  }
                  onClick={() => void handleConfirmImport()}
                  className="rounded-lg bg-eco-primary px-4 py-1.5 text-xs font-semibold text-white hover:bg-eco-primary-hover disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Confirm Import & Replace Active {DATASET_META[importKey].title}
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-4">
            <span className="text-xs text-[var(--text-muted)]">
              Want to return to the canonical bundled 2027 synthetic datasets?
            </span>
            <button
              type="button"
              onClick={() => void restoreDemoDatasets()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3 text-xs font-medium hover:bg-[var(--bg-surface-subtle)]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset to Demo Dataset
            </button>
          </div>
        </section>
      )}

      {/* TAB 4: DATA QUALITY CENTER */}
      {activeTab === 'quality' && (
        <div className="space-y-6">
          <div className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-xl p-4">
            <div>
              <h2 className="font-display text-[15px] font-bold text-[var(--text-primary)]">
                Activity Data Quality vs. Emission Factor Coverage
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Separated intentionally — legitimately unassigned factors (EF010–EF014) are NOT treated as corrupted CSV rows.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadQualityReport}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-eco-primary px-3 text-xs font-semibold text-white hover:bg-eco-primary-hover"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download Report CSV
            </button>
          </div>

          <section className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: 'Activity Validity',
                status: qr.totalInvalidRecords === 0 ? 'Valid' : 'Invalid',
                variant: qr.totalInvalidRecords === 0 ? ('emerald' as const) : ('danger' as const),
                detail: `${formatNumber(qr.totalValidRecords, 0)} valid / ${qr.totalInvalidRecords} invalid`,
              },
              {
                label: 'Duplicate Keys',
                status: qr.totalDuplicateRecords === 0 ? 'Valid' : 'Invalid',
                variant: qr.totalDuplicateRecords === 0 ? ('emerald' as const) : ('danger' as const),
                detail: `${qr.totalDuplicateRecords} duplicates across all schemas`,
              },
              {
                label: 'Factor Coverage',
                status: qr.unassignedEmissionFactors.length > 0 ? 'Warning' : 'Valid',
                variant: qr.unassignedEmissionFactors.length > 0 ? ('amber' as const) : ('emerald' as const),
                detail: `${qr.unassignedEmissionFactors.length} unassigned (EF010–EF014)`,
              },
              {
                label: 'Population Check',
                status: qr.populationConsistentAcrossDates ? 'Valid' : 'Warning',
                variant: qr.populationConsistentAcrossDates ? ('emerald' as const) : ('amber' as const),
                detail: `${qr.populationValuesObserved.join(', ') || 'N/A'} across dates`,
              },
            ].map((card) => (
              <div key={card.label} className="surface-card rounded-xl p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">{card.label}</span>
                  <Badge variant={card.variant}>{card.status}</Badge>
                </div>
                <p className="mt-2 text-xs text-[var(--text-muted)] tabular-nums">{card.detail}</p>
              </div>
            ))}
          </section>

          <section className="surface-card rounded-xl p-5">
            <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
              Coverage Warnings & Unassigned Factors
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-[var(--text-secondary)]">
              {qr.coverageWarnings.map((w, idx) => (
                <li key={idx} className="flex items-start gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/40 p-3">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-eco-accent" aria-hidden="true" />
                  <span>{w}</span>
                </li>
              ))}
              {qr.unsupportedCalculations.map((u, idx) => (
                <li key={`u-${idx}`} className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/40 p-3 dark:border-amber-900 dark:bg-amber-950/30">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-domain-electricity" aria-hidden="true" />
                  <span>{u}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
