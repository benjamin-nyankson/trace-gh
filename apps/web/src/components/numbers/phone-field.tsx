'use client';

import { parseGhanaNumber } from '@tracegh/validators';
import type { PhoneRejectionReason } from '@tracegh/constants';
import { CircleAlert, CircleCheck } from 'lucide-react';
import { useId, type ReactNode, type Ref } from 'react';
import { cn } from '@/lib/cn';

export const PHONE_ERRORS: Record<PhoneRejectionReason, string> = {
  MALFORMED: 'That isn’t a phone number. Use digits only, like 024 123 4567.',
  NOT_GHANA: 'Not a Ghana number. TraceGH only checks +233 numbers.',
  INVALID_LENGTH: 'Wrong length. Ghana numbers have 9 digits after the 0, like 024 123 4567.',
};

/** Live, non-blocking format feedback; the API is still the authority on submit. */
export function phoneFeedback(value: string): { ok: boolean; text: string } | null {
  if (value.trim().length < 4) return null;
  const r = parseGhanaNumber(value);
  if (!r.ok) return { ok: false, text: PHONE_ERRORS[r.reason] };
  return { ok: true, text: `Looks like ${r.number.nationalFormat}` };
}

/** "+233" prefixed number input with format feedback. Shared by Lookup, Scam checker and Reports. */
export function PhoneField({
  label,
  value,
  onChange,
  error,
  hint,
  touched,
  disabled,
  ref,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** A submit error (from the API or on submit), shown in place of live feedback. */
  error?: string | null;
  hint?: ReactNode;
  touched: boolean;
  disabled?: boolean;
  ref?: Ref<HTMLInputElement>;
}): ReactNode {
  const id = useId();
  const live = touched ? phoneFeedback(value) : null;
  const message = error ?? (live && !live.ok ? live.text : null);
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <div
        className={cn(
          'flex h-11 items-stretch overflow-hidden rounded-md border border-border bg-inset focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-accent-fg',
          message && 'border-danger',
        )}
      >
        <span className="grid place-items-center border-r border-border px-3 font-semibold text-muted tabular-nums">
          +233
        </span>
        <input
          ref={ref}
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="off"
          spellCheck={false}
          maxLength={20}
          placeholder="024 123 4567"
          value={value}
          disabled={disabled}
          aria-invalid={message ? true : undefined}
          aria-describedby={`${id}-msg`}
          onChange={(e) => {
            onChange(e.target.value);
          }}
          className="min-w-0 flex-1 bg-transparent px-3 text-md tabular-nums outline-none placeholder:text-subtle"
        />
      </div>
      <p id={`${id}-msg`} aria-live="polite" className="min-h-5 text-sm">
        {message ? (
          <span className="flex items-start gap-1.5 text-danger">
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {message}
          </span>
        ) : live?.ok ? (
          <span className="flex items-start gap-1.5 text-primary-fg">
            <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {live.text}
          </span>
        ) : (
          <span className="text-muted">{hint}</span>
        )}
      </p>
    </div>
  );
}

/** The API's reason for an INVALID_PHONE_NUMBER error, if it sent one. */
export function phoneErrorFromApi(details: unknown): string | null {
  if (typeof details !== 'object' || details === null || !('reason' in details)) return null;
  const { reason } = details;
  const match = Object.entries(PHONE_ERRORS).find(([code]) => code === reason);
  return match ? match[1] : null;
}
