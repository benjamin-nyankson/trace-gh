'use client';

import { CircleAlert, Info } from 'lucide-react';
import { cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface ControlProps {
  id?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}

export interface FieldProps {
  label: ReactNode;
  /** A single form control; it receives id, aria-describedby and aria-invalid. */
  children: ReactElement<ControlProps>;
  hint?: ReactNode;
  error?: ReactNode;
  /** Marks the label as optional. */
  optional?: boolean;
  className?: string;
}

/** Label + control + hint/error, wired for screen readers. Errors use icon + text, not colour alone. */
export function Field({
  label,
  children,
  hint,
  error,
  optional,
  className,
}: FieldProps): ReactNode {
  const autoId = useId();
  const id = children.props.id ?? autoId;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;
  const control = isValidElement(children)
    ? cloneElement(children, {
        id,
        ...(describedBy ? { 'aria-describedby': describedBy } : {}),
        ...(error ? { 'aria-invalid': true } : {}),
      })
    : children;

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
        {optional ? <span className="font-normal text-muted"> (optional)</span> : null}
      </label>
      {control}
      {error ? (
        <FieldMessage id={errorId} tone="error">
          {error}
        </FieldMessage>
      ) : null}
      {hint ? <FieldMessage id={hintId}>{hint}</FieldMessage> : null}
    </div>
  );
}

export function FieldMessage({
  id,
  tone = 'hint',
  children,
}: {
  id?: string | undefined;
  tone?: 'hint' | 'error';
  children: ReactNode;
}): ReactNode {
  const Icon = tone === 'error' ? CircleAlert : Info;
  return (
    <p
      id={id}
      className={cn(
        'flex items-start gap-1.5 text-sm',
        tone === 'error' ? 'text-danger' : 'text-muted',
      )}
    >
      <Icon aria-hidden="true" className="mt-px size-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
