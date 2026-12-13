'use client';

import { REPORT_CATEGORIES, type ReportCategory } from '@tracegh/constants';
import { CircleAlert } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

const HINTS: Record<ReportCategory, string> = {
  MOBILE_MONEY: 'Fake transfer, “wrong send”, PIN request',
  IMPERSONATION: 'Pretends to be a bank, network, police or relative',
  FAKE_PRIZE: '“You’ve won”, pay a fee to collect',
  INVESTMENT: 'Guaranteed returns, crypto, doubling money',
  PHISHING: 'Message with a link asking you to log in or pay',
  OTHER: 'Describe it below',
};

/** Scam category as native radio cards (arrow keys move between them). */
export function CategoryPicker({
  value,
  onChange,
  error,
  compact = false,
}: {
  value: ReportCategory | null;
  onChange: (value: ReportCategory) => void;
  error?: string | undefined;
  compact?: boolean;
}): ReactNode {
  const name = useId();
  return (
    <fieldset className="grid gap-1.5" aria-describedby={error ? `${name}-err` : undefined}>
      <legend className="mb-1.5 text-sm font-semibold">What kind of scam?</legend>
      <div
        className={cn('grid gap-2', compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 xl:grid-cols-3')}
      >
        {REPORT_CATEGORIES.map((c) => (
          <label
            key={c.code}
            className={cn(
              'flex cursor-pointer items-start gap-2.5 rounded-md border border-border bg-inset p-3',
              'has-checked:border-accent-fg has-checked:bg-[color-mix(in_oklab,var(--accent)_10%,var(--surface))]',
              'has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-accent-fg',
              error && 'border-danger',
            )}
          >
            <input
              type="radio"
              name={name}
              value={c.code}
              checked={value === c.code}
              onChange={() => {
                onChange(c.code);
              }}
              className="mt-0.5 size-4 shrink-0 accent-primary"
            />
            <span>
              <b className="block font-semibold">{c.label}</b>
              {compact ? null : <span className="block text-sm text-muted">{HINTS[c.code]}</span>}
            </span>
          </label>
        ))}
      </div>
      {error ? (
        <p id={`${name}-err`} className="flex items-center gap-1.5 text-sm text-danger">
          <CircleAlert aria-hidden="true" className="size-4" />
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
