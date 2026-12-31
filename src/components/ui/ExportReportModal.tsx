import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileText, Loader2, X } from 'lucide-react';
import { Badge } from './Badge';
import {
  buildReportPreview,
  generateSustainabilityPdf,
  type ReportSnapshotPayload,
  type ReportVariant,
} from '@/services/reportService';
import { cn } from '@/utils';

interface ExportReportModalProps {
  open: boolean;
  onClose: () => void;
  payload: ReportSnapshotPayload | null;
}

export function ExportReportModal({ open, onClose, payload }: ExportReportModalProps) {
  const [variant, setVariant] = useState<ReportVariant>('executive');
  const [generating, setGenerating] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  if (!open) return null;

  const preview = payload ? buildReportPreview(payload, variant) : null;

  const handleDownload = async () => {
    if (!payload || generating) return;
    setGenerating(true);
    setFeedback(null);
    try {
      const result = await generateSustainabilityPdf(payload, variant);
      setFeedback({
        type: 'ok',
        text: `Downloaded ${result.fileName} (${result.pageCount} page${result.pageCount === 1 ? '' : 's'}).`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'PDF generation failed.',
      });
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-report-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div className="fixed inset-0 bg-black/45 backdrop-blur-[1px]" onClick={onClose} />
      <div className="surface-card relative z-10 w-full max-w-lg rounded-xl p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-eco-primary dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
              <FileText className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="export-report-title" className="font-display text-base font-bold text-[var(--text-primary)]">
                Export Sustainability PDF Report
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Snapshot captured from active dataset & assumptions
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="rounded-lg border border-[var(--border-subtle)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          {(
            [
              ['executive', 'Executive Summary', 'Concise 1–2 page judge overview'],
              ['complete', 'Complete Report', 'Full multi-page audit & factors'],
            ] as const
          ).map(([id, title, sub]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setVariant(id);
                setFeedback(null);
              }}
              className={cn(
                'rounded-xl border p-3 text-left transition-colors',
                variant === id
                  ? 'border-eco-primary bg-emerald-50 dark:border-eco-accent dark:bg-emerald-950/40'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/40',
              )}
            >
              <div className="text-xs font-bold text-[var(--text-primary)]">{title}</div>
              <div className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">{sub}</div>
            </button>
          ))}
        </div>

        {preview && (
          <div className="mt-4 space-y-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/50 p-3.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-semibold text-[var(--text-primary)]">
                {preview.fileName}
              </span>
              <Badge variant="amber">Synthetic Data</Badge>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {preview.headlineMetrics.map((m) => (
                <div key={m.label} className="rounded bg-[var(--bg-surface)] px-2.5 py-1.5">
                  <div className="text-[10px] text-[var(--text-muted)]">{m.label}</div>
                  <div className="font-semibold text-[var(--text-primary)] tabular-nums">{m.value}</div>
                </div>
              ))}
            </div>
            <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-[var(--text-secondary)]">
              {preview.sections.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </div>
        )}

        {feedback && (
          <div
            className={cn(
              'mt-3 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs',
              feedback.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200',
            )}
          >
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--border-strong)] px-3.5 py-2 text-xs font-medium"
          >
            Close
          </button>
          <button
            type="button"
            disabled={!payload || generating}
            onClick={() => void handleDownload()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-eco-primary px-4 py-2 text-xs font-semibold text-white hover:bg-eco-primary-hover disabled:opacity-50"
          >
            {generating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            {generating ? 'Generating PDF…' : 'Download PDF'}
          </button>
        </div>
      </div>
    </div>
  );
}
