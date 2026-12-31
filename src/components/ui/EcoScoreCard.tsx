import { Award, Clock } from 'lucide-react';
import { Badge } from './Badge';
import type { EcoScoreResult } from '@/types';
import { cn } from '@/utils';

interface EcoScoreCardProps {
  result: EcoScoreResult;
  className?: string;
}

const DOMAIN_BAR_COLOR = {
  electricity: 'bg-domain-electricity',
  transportation: 'bg-domain-transport',
  recycling: 'bg-domain-recycling',
  overall: 'bg-eco-accent',
} as const;

export function EcoScoreCard({ result, className }: EcoScoreCardProps) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const numericScore = result.score ?? 0;
  const dashOffset = circumference - (numericScore / 100) * circumference;

  return (
    <section
      className={cn(
        'surface-card flex h-full flex-col justify-between rounded-xl p-4 sm:p-5',
        className,
      )}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-display text-[15px] font-bold text-[var(--text-primary)]">
              Campus EcoScore
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Weighted 0–100 composite index
            </p>
          </div>
          <Badge variant="neutral">
            <Award className="h-3 w-3 text-eco-accent" aria-hidden="true" />
            {result.status === 'pending' ? 'Pending' : result.rating}
          </Badge>
        </div>

        <div className="mt-5 flex flex-col items-center justify-center sm:flex-row sm:gap-6">
          <div className="relative h-32 w-32 shrink-0">
            <svg
              viewBox="0 0 128 128"
              className="h-full w-full -rotate-90"
              role="img"
              aria-label={
                result.score === null
                  ? 'Campus EcoScore pending calculation'
                  : `Campus EcoScore ${result.score} out of 100`
              }
            >
              <circle
                cx="64"
                cy="64"
                r={radius}
                fill="none"
                stroke="var(--bg-surface-subtle)"
                strokeWidth="11"
              />
              <circle
                cx="64"
                cy="64"
                r={radius}
                fill="none"
                stroke={result.score === null ? 'var(--border-strong)' : '#10B981'}
                strokeWidth="11"
                strokeDasharray={result.score === null ? '6 6' : circumference}
                strokeDashoffset={result.score === null ? 0 : dashOffset}
                strokeLinecap="round"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-display text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                {result.score === null ? '—' : result.score}
              </span>
              <span className="text-[10.5px] font-medium text-[var(--text-muted)]">
                {result.score === null ? 'of 100' : result.rating}
              </span>
            </div>
          </div>

          <div className="mt-4 w-full space-y-3 sm:mt-0">
            {result.dimensions.map((dim) => (
              <div key={dim.id}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--text-secondary)]">
                    {dim.label}
                  </span>
                  <span className="text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
                    {dim.score === null ? `${dim.weightPct}% weight` : `${dim.score}/100`}
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-surface-subtle)]">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all duration-300',
                      dim.score === null
                        ? 'w-1/5 opacity-30'
                        : '',
                      DOMAIN_BAR_COLOR[dim.id],
                    )}
                    style={dim.score === null ? undefined : { width: `${dim.score}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-5 flex items-start gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/70 p-3">
        <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
        <p className="text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
          {result.note}
        </p>
      </div>
    </section>
  );
}
