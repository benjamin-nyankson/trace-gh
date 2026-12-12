'use client';

import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  disabled?: boolean;
}

/**
 * Single choice from a few options (period switches, filters). Built on native radio inputs,
 * so the browser provides arrow-key selection, form semantics and screen-reader support.
 */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onValueChange,
  className,
}: {
  /** Accessible name for the group. */
  label: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onValueChange: (value: T) => void;
  className?: string;
}): ReactNode {
  const name = useId();
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn('inline-flex rounded-md border border-border bg-inset p-0.5', className)}
    >
      {options.map((o) => (
        <label
          key={o.value}
          className={cn(
            'relative inline-flex h-8 items-center rounded-sm px-3 text-sm font-semibold whitespace-nowrap text-muted',
            'hover:text-text has-checked:bg-surface has-checked:text-text has-checked:shadow-[0_0_0_1px_var(--border)]',
            'has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-accent-fg',
            o.disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
          )}
        >
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={o.value === value}
            disabled={o.disabled ?? false}
            onChange={() => {
              onValueChange(o.value);
            }}
            className="peer sr-only"
          />
          {o.label}
        </label>
      ))}
    </div>
  );
}
