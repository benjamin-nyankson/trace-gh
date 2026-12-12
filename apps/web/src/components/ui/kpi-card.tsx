import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { DemoTag } from './badge';

export interface KpiCardProps {
  label: string;
  /** Pre-formatted value, or "—" when unavailable. */
  value: ReactNode;
  icon?: LucideIcon;
  /** Short context line under the value (for example "5 older than 3 days"). */
  note?: ReactNode;
  noteTone?: 'muted' | 'warn';
  /** Synthetic/demo figure: shows the DEMO tag below the value (approved Overview revision). */
  demo?: boolean;
  className?: string;
}

/** KPI tile. Labels are shown in full and may wrap to two lines; they are never truncated. */
export function KpiCard({
  label,
  value,
  icon: Icon,
  note,
  noteTone = 'muted',
  demo = false,
  className,
}: KpiCardProps): ReactNode {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-1 rounded-lg border border-border bg-surface p-3',
        className,
      )}
    >
      <div className="flex items-start gap-2">
        <span className="min-w-0 flex-1 text-sm leading-4 font-medium text-muted">{label}</span>
        {Icon ? <Icon aria-hidden="true" className="size-4 shrink-0 text-muted" /> : null}
      </div>
      <span className="text-kpi font-semibold tracking-tight">{value}</span>
      {demo ? <DemoTag className="self-start" /> : null}
      {note ? (
        <span className={cn('text-sm', noteTone === 'warn' ? 'text-warning' : 'text-muted')}>
          {note}
        </span>
      ) : null}
    </div>
  );
}
