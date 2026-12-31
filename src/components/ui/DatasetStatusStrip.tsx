import { CheckCircle2, Database, AlertTriangle } from 'lucide-react';
import { Badge } from './Badge';
import type { DataQualityReport } from '@/types';
import { formatNumber } from '@/utils';

interface DatasetStatusStripProps {
  report: DataQualityReport;
  onInspectData?: () => void;
}

export function DatasetStatusStrip({ report, onInspectData }: DatasetStatusStripProps) {
  const { datasets } = report;
  const items = [
    { label: 'Electricity', count: datasets.electricity.validRecords, unit: 'rows' },
    { label: 'Transportation', count: datasets.transportation.validRecords, unit: 'rows' },
    { label: 'Waste', count: datasets.waste.validRecords, unit: 'rows' },
    { label: 'Factors', count: datasets.emissionFactors.validRecords, unit: 'refs' },
  ];

  return (
    <section
      aria-label="Loaded dataset status"
      className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3"
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
          <Database className="h-3.5 w-3.5 text-eco-accent" aria-hidden="true" />
          <span>2027 CSV Data Loaded</span>
        </div>

        <Badge variant={report.totalInvalidRecords === 0 ? 'emerald' : 'amber'}>
          {report.totalInvalidRecords === 0 ? (
            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
          ) : (
            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
          )}
          {report.totalInvalidRecords === 0
            ? `${formatNumber(report.totalValidRecords, 0)} valid`
            : `${report.totalInvalidRecords} invalid`}
        </Badge>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-[var(--text-muted)]">
          {items.map((item) => (
            <span key={item.label} className="tabular-nums">
              {item.label}:{' '}
              <strong className="font-semibold text-[var(--text-secondary)]">
                {formatNumber(item.count, 0)}
              </strong>
            </span>
          ))}
        </div>
      </div>

      {onInspectData && (
        <button
          type="button"
          onClick={onInspectData}
          className="text-xs font-medium text-eco-primary hover:underline dark:text-eco-accent"
        >
          View Data Quality
        </button>
      )}
    </section>
  );
}
