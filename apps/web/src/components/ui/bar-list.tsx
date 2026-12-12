import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface BarListItem {
  key: string;
  label: ReactNode;
  value: number;
  /** Text shown at the end of the row. Defaults to the number. Use words ("most", "few") where counts must stay hidden. */
  display?: ReactNode;
  tone?: 'primary' | 'accent' | 'warning' | 'muted';
}

const FILL = {
  primary: 'bg-primary-fg',
  accent: 'bg-accent-fg',
  warning: 'bg-warning',
  muted: 'bg-muted',
} as const;

/**
 * Horizontal bars for small categorical breakdowns. Each row has its label and value as text,
 * so the chart reads without colour or the bar length.
 */
export function BarList({
  items,
  label,
  max,
  className,
}: {
  items: readonly BarListItem[];
  /** Accessible name of the list. */
  label: string;
  max?: number;
  className?: string;
}): ReactNode {
  const top = max ?? Math.max(1, ...items.map((i) => i.value));
  return (
    <ul aria-label={label} className={cn('grid gap-2.5', className)}>
      {items.map((it) => {
        const pct = Math.max(0, Math.min(100, (it.value / top) * 100));
        return (
          <li key={it.key} className="grid gap-1">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0">{it.label}</span>
              <span className="shrink-0 font-semibold">
                {it.display ?? it.value.toLocaleString('en-GH')}
              </span>
            </div>
            <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-inset">
              <div
                className={cn('h-full rounded-full', FILL[it.tone ?? 'primary'])}
                style={{ width: `${String(pct)}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
