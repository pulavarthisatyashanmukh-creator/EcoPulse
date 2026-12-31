import { cn } from '@/utils';

interface EcoPulseLogoProps {
  collapsed?: boolean;
  className?: string;
}

export function EcoPulseLogo({ collapsed = false, className }: EcoPulseLogoProps) {
  return (
    <div className={cn('flex items-center gap-2.5 select-none', className)}>
      <svg
        width="36"
        height="36"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="EcoPulse logo mark"
        className="shrink-0"
      >
        <rect width="36" height="36" rx="9" fill="#064E3B" />
        <path
          d="M18 6.5C11.2 8.2 7.5 13.7 8.4 20.6C9 25.1 12.6 28.4 17.3 29.2C23.8 28.1 28.4 22.8 28 15.8C27.6 10.6 23.6 7.5 18 6.5Z"
          stroke="#10B981"
          strokeWidth="1.9"
          strokeLinejoin="round"
          fill="#10B981"
          fillOpacity="0.16"
        />
        <path
          d="M6.5 19.2H12.2L14.8 13.5L17.9 23.2L20.8 16.5L23.1 19.2H29.5"
          stroke="#ECFDF5"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {!collapsed && (
        <div className="min-w-0 leading-tight">
          <div className="font-display text-[17px] font-bold tracking-tight text-[var(--text-primary)]">
            Eco<span className="text-eco-accent">Pulse</span>
          </div>
          <div className="truncate text-[10.5px] font-medium text-[var(--text-muted)]">
            Campus Sustainability
          </div>
        </div>
      )}
    </div>
  );
}
